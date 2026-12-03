"""Single-writer O29 transactions and deterministic S09 runtime on CPU."""
import base64
import binascii
import copy
import hashlib
import io
import json
import pickle
import sys
import tempfile
import uuid
from pathlib import Path

import torch
from PIL import Image

from cnn import AUGMENT, DTYPE, RECIPE, SELECTION, ScratchCNN, digest, macro_f1, optimizer_for
from preprocess import RECIPE_ID, augment, decode, fit_geometry, fit_statistics, generator, normalize
from transfer import (RECIPE_ID as TRANSFER_RECIPE, STATISTICS as TRANSFER_STATS,
                      WEIGHT_SHA256, TransferCNN, available_weights, image_tensor)

SEED = RECIPE['seed']
BATCH_SIZE = RECIPE['batch_size']
ENV = {'device': 'cpu', 'dtype': str(DTYPE), 'torch': str(torch.__version__), 'python': sys.version.split()[0],
       'deterministic': True, 'threads': torch.get_num_threads(), 'version': 'simlearn-cpu-v1'}
MAX_EPOCHS = 20


def require(ok, message):
    if not ok:
        raise ValueError(message)


def valid_identifier(value):
    return isinstance(value, str) and 0 < len(value) <= 512


class Run:
    def __init__(self, args):
        identity = args.get('identity')
        self.id = uuid.UUID(identity).hex if identity else uuid.uuid4().hex
        provenance = args.get('provenance')
        self.model_kind = args.get('modelKind', 'scratch')
        require(self.model_kind in ('scratch', 'transfer'), 'O20 · Model seçimi geçersiz.')
        if self.model_kind == 'transfer':
            availability = available_weights()
            require(availability['available'], availability.get('error'))

        require(provenance in ('analytic', 'live') and valid_identifier(args.get('datasetVersion')) and
                valid_identifier(args.get('splitVersion')), 'O04 · Yetkili ve sürümlü split gerekli.')
        members = args.get('members')
        require(isinstance(members, dict) and set(members) == {'train', 'val', 'test'}, 'O04 · Üç ayrık bölüm gerekli.')
        self.members, seen, groups, contents = {}, set(), {}, {}
        for lane, rows in members.items():
            require(isinstance(rows, list) and rows, 'O04 · Boş bölüm var.')
            self.members[lane] = []
            for index, row in enumerate(rows):
                sample, group, truth = row.get('sample_id'), row.get('group_id'), row.get('truth')
                hash_value = row.get('content_hash')
                require(valid_identifier(sample) and sample not in seen and valid_identifier(group) and
                        type(truth) is int and truth in (0, 1, 2) and isinstance(hash_value, str) and
                        len(hash_value) == 64 and all(char in '0123456789abcdef' for char in hash_value),
                        'O04 · Kayıt kimliği, sınıf veya dosya özeti geçersiz.')
                require(groups.setdefault(group, lane) == lane, 'O04 · Fiziksel grup sızıntısı.')
                require(contents.setdefault(hash_value, lane) == lane, 'O04 · Aynı kare birden çok bölümde.')
                seen.add(sample)
                self.members[lane].append({'sample_id': sample, 'group_id': group, 'truth': truth,
                                           'content_hash': hash_value, 'orientation': row.get('orientation'),
                                           'slices': row.get('slices', {}), 'storage': f'{lane}-{index}'})
        self.rows = {row['sample_id']: row for rows in self.members.values() for row in rows}
        self.contract = {'datasetVersion': args['datasetVersion'], 'splitVersion': args['splitVersion'],
                         'recipeId': TRANSFER_RECIPE if self.model_kind == 'transfer' else RECIPE_ID,
                         'modelKind': self.model_kind, 'pretrained': WEIGHT_SHA256 if self.model_kind == 'transfer' else None,
                         'provenance': provenance, 'environment': ENV,
                         'membership': digest(self.members), 'trainingRecipe': digest(RECIPE), 'classOrder': [0, 1, 2]}
        self.directory = tempfile.TemporaryDirectory(prefix='simlearn-frames-')
        self.folder = Path(self.directory.name)
        self.loaded = set()
        self.statistics = None
        self.active = None
        self.candidate = None
        self.last_commit = None
        self.frozen = None
        self.report = None
        self.revision = 0

    def close(self):
        self.directory.cleanup()

    def ingest(self, sample, encoded):
        require(self.active is None and sample in self.rows, 'O31 · Kayıt bölüme bağlanmadı veya train başladı.')
        row = self.rows[sample]
        data = base64.b64decode(encoded, validate=True)
        require(len(data) <= 24 * 1024 * 1024, 'O31 · Bir kare için 24 MiB sınırı.')
        pixels, orientation = decode(data, row['content_hash'], row['orientation'])
        (self.folder / row['storage']).write_bytes(data)
        self.loaded.add(sample)
        return {'loaded': len(self.loaded), 'sample_id': sample, 'shape': list(pixels.shape), 'orientation': orientation}

    def rgb(self, row, epoch=None):
        raw, orientation = decode((self.folder / row['storage']).read_bytes(), row['content_hash'], row['orientation'])
        shape = list(raw.shape)
        transformed, info = (raw, None) if epoch is None else augment(raw, SEED, epoch, row['sample_id'],
                                                                     AUGMENT['flip_probability'], AUGMENT['brightness_interval'])
        if self.model_kind == 'transfer':
            resized, pad = image_tensor(transformed), [0, 0, 0, 0]
        else:
            resized, pad = fit_geometry(transformed)
        return resized, {'sample_id': row['sample_id'], 'rawShape': shape, 'pad': pad, 'orientation': orientation,
                         'augmentation': info, 'rgbProbe': resized[:, resized.shape[1] // 2, resized.shape[2] // 2].tolist()}

    def model(self, phase=1):
        return TransferCNN(SEED, phase) if self.model_kind == 'transfer' else ScratchCNN(SEED)

    def optimizer(self, model):
        return model.optimizer() if self.model_kind == 'transfer' else optimizer_for(model)

    def tensor(self, image):
        return image if self.model_kind == 'transfer' else normalize(image, self.statistics, DTYPE)

    def ready(self):
        require(self.loaded == set(self.rows), 'O31 · Üç bölümün bağlı dosyaları eksik.')
        if self.active is not None:
            return self.snapshot()
        self.statistics = TRANSFER_STATS if self.model_kind == 'transfer' else fit_statistics(
            self.rgb(row)[0] for row in self.members['train'])
        model = self.model()
        self.active = {'model': model, 'optimizer': self.optimizer(model), 'transferPhase': 1, 'phaseStart': 0, 'epoch': 1, 'position': 0, 'globalStep': 0,
                       'badEpochs': 0, 'best': None, 'logs': [], 'phase': 'train', 'trace': None, 'scheduler': None}
        return self.snapshot()

    def snapshot(self, state=None):
        state = state or self.active
        if state is None:
            return {'run': self.id, 'phase': 'intake', 'loaded': len(self.loaded), 'required': len(self.rows),
                    'contract': self.contract, 'revision': self.revision}
        keys = ('epoch', 'position', 'globalStep', 'badEpochs', 'phase', 'trace', 'logs', 'transferPhase', 'phaseStart')
        return {**{key: state[key] for key in keys}, 'run': self.id, 'revision': self.revision,
                'weightVersion': f"{self.id}/theta/{state['globalStep']}", 'statistics': self.statistics,
                'best': {key: state['best'][key] for key in ('epoch', 'score', 'globalStep')} if state['best'] else None,
                'contract': self.contract, 'splitCounts': {lane: len(rows) for lane, rows in self.members.items()},
                'optimizerGroups': [{'name': group.get('name', 'scratch'), 'lr': group['lr']} for group in state['optimizer'].param_groups],
                'batchSize': BATCH_SIZE, 'batchCount': (len(self.members['train']) + BATCH_SIZE - 1) // BATCH_SIZE,
                'testLock': self.frozen is None, 'fingerprint': self.frozen['fingerprint'] if self.frozen else None,
                'frozenWeightsVersion': self.frozen['weightsVersion'] if self.frozen else None}

    def state_digest(self, state=None):
        state = state or self.active
        return digest({'model': state['model'].state_dict(), 'optimizer': state['optimizer'].state_dict(),
                       'scheduler': state['scheduler'], 'epoch': state['epoch'], 'position': state['position'],
                       'globalStep': state['globalStep'], 'badEpochs': state['badEpochs'], 'best': state['best'],
                       'logs': state['logs'], 'phase': state['phase'], 'transferPhase': state['transferPhase'],
                       'phaseStart': state['phaseStart'], 'contract': self.contract, 'stats': self.statistics})

    def train(self, candidate):
        model, opt = candidate['model'], candidate['optimizer']
        model.train()
        train = self.members['train']
        epoch, offset = candidate['epoch'], candidate['position']
        order = torch.randperm(len(train), generator=generator(SEED, f'sample-order/{epoch}')).tolist()
        rows = [train[i] for i in order[offset:offset + BATCH_SIZE]]
        prepared = [self.rgb(row, epoch) for row in rows]
        tensor = torch.stack([self.tensor(image) for image, _ in prepared])
        labels = torch.tensor([row['truth'] for row in rows], dtype=torch.long)
        first = model.track_weight()
        before = float(first.flatten()[0].detach())
        opt.zero_grad(set_to_none=True)
        logits, gap, layers = model(tensor, trace=True)
        loss = torch.nn.functional.cross_entropy(logits, labels)
        loss.backward()
        gradient = float(first.grad.flatten()[0])
        require(torch.isfinite(loss).item() and all(torch.isfinite(param.grad).all().item()
                                                  for param in model.parameters() if param.requires_grad), 'O29 · Sonlu olmayan aday.')
        opt.step()
        after = float(first.flatten()[0].detach())
        require(all(torch.isfinite(param).all().item() for param in model.parameters()), 'O29 · Sonlu olmayan ağırlık adayı.')
        candidate['globalStep'] += 1
        candidate['position'] += len(rows)
        candidate['trace'] = {'op_id': 'O29', 'sampleIds': [row['sample_id'] for row in rows], 'frame': prepared[0][1],
                              'shape': list(tensor.shape), 'layers': layers, 'logits': logits[0].detach().tolist(),
                              'gap': gap[0, :6].detach().tolist(), 'loss': float(loss.detach()), 'gradient': gradient,
                              'target': int(labels[0]), 'weight': [before, after], 'lr': RECIPE['lr'],
                              'globalStep': candidate['globalStep'], 'optimizerStep': int(opt.state[first]['step']),
                              'runningCount': model.running_count(),
                              'trackedParameter': 'head.weight[0,0]' if self.model_kind == 'transfer' else 'conv1.weight[0,0,0,0]'}
        candidate['phase'] = 'validate' if candidate['position'] == len(train) else 'train'

    @torch.no_grad()
    def infer(self, model, lane):
        before = digest(model.state_dict())
        model.eval()
        members = self.members[lane]
        predictions, loss = [], 0
        for start in range(0, len(members), BATCH_SIZE):
            refs = members[start:start + BATCH_SIZE]
            values = torch.stack([self.tensor(self.rgb(row)[0]) for row in refs])
            logits, _, _ = model(values)
            probability = torch.softmax(logits.to(torch.float64), dim=-1)
            log_probability = torch.log_softmax(logits.to(torch.float64), dim=-1)
            for i, ref in enumerate(refs):
                guess = int(probability[i].argmax())
                confidence = float(probability[i, guess])
                record = {'sample_id': ref['sample_id'], 'group_id': ref['group_id'], 'logits': logits[i].tolist(),
                          'p': probability[i].tolist(), 'y_pred': guess, 'confidence': confidence, 'accepted': True,
                          'slices': ref['slices'], 'labelPhase': 'after_decision'}
                record['y_true'] = ref['truth']
                loss -= float(log_probability[i, ref['truth']])
                predictions.append(record)
        require(before == digest(model.state_dict()), 'O22/O30 · Eval durum mutasyonu.')
        return predictions, loss / len(predictions)

    def validate(self, candidate):
        rows, ce = self.infer(candidate['model'], 'val')
        observed = macro_f1(rows)
        epoch = candidate['epoch']
        score = observed['macroF1']
        best = candidate['best']
        if best is None or score > best['score'] + SELECTION['min_delta']:
            candidate['best'] = {'epoch': epoch, 'score': score, 'globalStep': candidate['globalStep'],
                                 'weights': copy.deepcopy(candidate['model'].state_dict())}
            candidate['badEpochs'] = 0
        else:
            candidate['badEpochs'] += 1
        stop = candidate['badEpochs'] >= SELECTION['patience'] or epoch >= MAX_EPOCHS
        result = {'epoch': epoch, 'valCE': ce, **observed, 'bestEpoch': candidate['best']['epoch'],
                  'badEpochs': candidate['badEpochs'], 'stop': stop, 'op_id': 'O30'}
        candidate['logs'].append(result)
        candidate['trace'] = result
        candidate['phase'] = 'selected' if stop else 'boundary'

    def prepare(self, expected):
        require(self.active is not None and expected == self.revision and self.frozen is None and
                self.active['phase'] in ('train', 'validate', 'boundary'), 'O29 · Adım veya sürüm geçersiz.')
        if self.candidate is None:
            candidate = copy.deepcopy(self.active)
            if candidate['phase'] == 'validate':
                self.validate(candidate)
            else:
                if candidate['phase'] == 'boundary':
                    candidate['epoch'] += 1
                    candidate['position'] = 0
                    candidate['phase'] = 'train'
                self.train(candidate)
            token = digest([self.id, expected, self.state_digest(candidate)])
            self.candidate = {'token': token, 'state': candidate}
        return {'token': self.candidate['token'], 'expected': expected,
                'preview': self.snapshot(self.candidate['state'])}

    def commit(self, expected, token):
        if self.last_commit is not None and self.last_commit[:2] == (expected, token):
            return self.last_commit[2]
        require(self.candidate is not None and self.candidate['token'] == token and self.revision == expected,
                'O29 · Eski veya eşleşmeyen commit.')
        self.active = self.candidate['state']
        self.candidate = None
        self.revision += 1
        committed = self.snapshot()
        self.last_commit = (expected, token, committed)
        return committed

    def at_boundary(self):
        return self.active is not None and self.active['phase'] in ('boundary', 'selected') and self.candidate is None

    def seal(self, expected):
        require(expected == self.revision and self.at_boundary() and self.active['best'] is not None,
                'E07 · Yayımlanmış epoch sınırı ve O19 seçimi gerekiyor.')
        if self.frozen is None:
            best = self.active['best']
            body = {'weights': copy.deepcopy(best['weights']), 'bestEpoch': best['epoch'],
                    'weightsVersion': f"{self.id}/theta/{best['globalStep']}", 'contract': self.contract,
                    'statistics': self.statistics, 'metricProtocol': 'o23-classification/v1',
                    'policy': {'temperature': 1, 'rejectThreshold': None}}
            self.frozen = {**body, 'fingerprint': digest(body)}
        return self.snapshot()

    def test(self, fingerprint):
        require(self.frozen is not None and self.frozen['fingerprint'] == fingerprint, 'E08 · Test kilidi veya fingerprint geçersiz.')
        if self.report is None:
            before = self.state_digest()
            model = self.model()
            model.load_state_dict(self.frozen['weights'])
            rows, ce = self.infer(model, 'test')
            after = self.state_digest()
            require(before == after, 'E09 · Test durumu değişti.')
            self.report = {'op_id': 'O22', 'fingerprint': fingerprint, 'rows': rows, 'nll': ce,
                           'metrics': macro_f1(rows), 'audit': {'before': before, 'after': after, 'noGrad': True, 'updates': 0},
                           'provenance': self.contract['provenance'], 'bestEpoch': self.frozen['bestEpoch']}
        return self.report

    def phase_two(self, expected):
        require(self.model_kind == 'transfer' and self.at_boundary() and expected == self.revision and
                self.frozen is None and self.active['transferPhase'] == 1 and self.active['epoch'] < MAX_EPOCHS,
                'O20 · Faz 2 için tamamlanmış Faz 1 epoch sınırı gerekli.')
        staged = copy.deepcopy(self.active)
        model, optimizer = staged['model'], staged['optimizer']
        moment = digest([optimizer.state[param] for param in model.backbone.fc.parameters()])
        model.set_phase(2)
        staged['optimizer'] = model.optimizer(optimizer)
        require(moment == digest([staged['optimizer'].state[param] for param in model.backbone.fc.parameters()]),
                'O20 · Başlık optimizer anları korunamadı.')
        staged['transferPhase'] = 2
        staged['phaseStart'] = staged['globalStep']
        staged['phase'] = 'boundary'
        staged['badEpochs'] = 0
        self.active = staged
        self.revision += 1
        self.last_commit = None
        return self.snapshot()

    def save(self, expected):
        require(expected == self.revision and self.at_boundary(), 'E14 · Resume kaydı epoch sınırında alınır.')
        buffer = io.BytesIO()
        state = {k: v for k, v in self.active.items() if k not in ('model', 'optimizer')}
        state.update(model=self.active['model'].state_dict(), optimizer=self.active['optimizer'].state_dict())
        torch.save({'state': state, 'seed': SEED, 'rng': 'sha256-torch-v1', 'contract': self.contract,
                    'statistics': self.statistics}, buffer)
        content = buffer.getvalue()
        return {'format': 'simlearn.torch-resume/v1', 'sha256': hashlib.sha256(content).hexdigest(),
                'bytes': base64.b64encode(content).decode('ascii')}

    def restore(self, envelope, expected):
        require(self.active is not None and expected == self.revision and self.candidate is None and
                self.frozen is None and envelope.get('format') == 'simlearn.torch-resume/v1',
                'E14 · Mevcut dal ve resume şeması uyumsuz.')
        data = base64.b64decode(envelope['bytes'], validate=True)
        require(hashlib.sha256(data).hexdigest() == envelope.get('sha256'), 'E14 · Resume SHA-256 uyuşmuyor.')
        saved = torch.load(io.BytesIO(data), map_location='cpu', weights_only=True)
        if self.model_kind == 'scratch' and 'modelKind' not in saved['contract']:
            saved['contract'] = {**saved['contract'], 'modelKind': 'scratch', 'pretrained': None}
            saved['state'] = {**saved['state'], 'transferPhase': 1, 'phaseStart': 0}
        require(saved['contract'] == self.contract and saved['statistics'] == self.statistics and saved['seed'] == SEED and
                saved['rng'] == 'sha256-torch-v1', 'E14 · Dataset, split, reçete, RNG veya ortam uyumsuz.')
        state = saved['state']
        steps_per_epoch = (len(self.members['train']) + BATCH_SIZE - 1) // BATCH_SIZE
        require(state['phase'] in ('boundary', 'selected') and state['position'] == len(self.members['train']) and
                isinstance(state['epoch'], int) and 1 <= state['epoch'] <= MAX_EPOCHS and
                state['globalStep'] == steps_per_epoch * state['epoch'] and state['best'] is not None and
                len(state['logs']) == state['epoch'] and state['scheduler'] is None and
                1 <= state['best']['epoch'] <= state['epoch'] and
                state['best']['globalStep'] == state['best']['epoch'] * steps_per_epoch,
                'E14 · Resume epoch/sampler sınırı uyumsuz.')
        model = self.model(state['transferPhase'])
        opt = self.optimizer(model)
        expected_groups = [{k: v for k, v in group.items() if k != 'params'} for group in opt.state_dict()['param_groups']]
        saved_groups = [{k: v for k, v in group.items() if k != 'params'} for group in state['optimizer']['param_groups']]
        require(expected_groups == saved_groups, 'E14 · AdamW reçetesi değişmiş.')
        model.load_state_dict(state['model'])
        opt.load_state_dict(state['optimizer'])
        require(all(torch.isfinite(value).all().item() for value in model.state_dict().values()),
                'E14 · Tensör durumu geçersiz.')
        for group in opt.param_groups:
            steps = state['globalStep'] - (state['phaseStart'] if group.get('name') == 'layer4_non_bn' else 0)
            for param in group['params']:
                item = opt.state.get(param, {})
                require((steps == 0 and not item) or (int(item['step']) == steps and all(
                    item[name].shape == param.shape and torch.isfinite(item[name]).all().item()
                    for name in ('exp_avg', 'exp_avg_sq'))), 'E14 · Optimizer imleci veya tensör durumu geçersiz.')
        self.active = {**state, 'model': model, 'optimizer': opt}
        self.revision += 1
        self.last_commit = None
        return self.snapshot()


runs = {}


def dispatch(args):
    action = args.get('action')
    if action == 'health':
        return ENV
    if action == 'transfer_health':
        return available_weights()
    if action == 'open':
        run = Run(args)
        if run.id in runs:
            run.close()
            raise ValueError('Canlı çalışma kimliği zaten var.')
        runs[run.id] = run
        return run.snapshot()
    run = runs.get(args.get('run'))
    require(run is not None, 'Canlı çalışma dalı bulunamadı.')
    if action == 'close':
        runs.pop(run.id).close()
        return {'closed': True}
    calls = {
        'image': lambda: run.ingest(args['sample'], args['bytes']),
        'ready': run.ready,
        'status': run.snapshot,
        'prepare': lambda: run.prepare(args['expected']),
        'commit': lambda: run.commit(args['expected'], args['token']),
        'seal': lambda: run.seal(args['expected']),
        'test': lambda: run.test(args['fingerprint']),
        'save': lambda: run.save(args['expected']),
        'restore': lambda: run.restore(args['envelope'], args['expected']),
        'phase_two': lambda: run.phase_two(args['expected']),
    }
    require(action in calls, 'Bilinmeyen canlı işlem.')
    return calls[action]()


def main():
    for line in sys.stdin:
        request = {}
        try:
            request = json.loads(line)
            response = {'id': request['id'], 'result': dispatch(request['args'])}
        except (ValueError, TypeError, AttributeError, IndexError, KeyError, RuntimeError, OSError, binascii.Error,
                Image.DecompressionBombError, pickle.UnpicklingError) as error:
            response = {'id': request.get('id'), 'error': str(error)}
        print(json.dumps(response, ensure_ascii=True, allow_nan=False), flush=True)
    for run in runs.values():
        run.close()


if __name__ == '__main__':
    main()
