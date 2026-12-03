"""Official CPU transfer checks. SIMLEARN_RESNET18_WEIGHTS points to the pinned archive."""
import io
import hashlib
import base64
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
import torch
from PIL import Image
from torchvision.models import ResNet18_Weights, resnet18
from cnn import digest
from runtime import Run
from transfer import WEIGHT_SHA256, TransferCNN, available_weights, image_tensor, official_weights


class TransferTest(unittest.TestCase):
    def test_guard(self):
        with patch.dict(os.environ, {'SIMLEARN_RESNET18_WEIGHTS': ''}):
            self.assertFalse(available_weights()['available'])
        with tempfile.NamedTemporaryFile(suffix='.pth', delete=False) as damaged:
            damaged.write(b'invalid file')
        try:
            with patch.dict(os.environ, {'SIMLEARN_RESNET18_WEIGHTS': damaged.name}):
                self.assertIn('SHA-256', available_weights()['error'])
        finally:
            Path(damaged.name).unlink()

    def test_reference_and_official_transform(self):
        raw = torch.arange(81 * 112 * 3, dtype=torch.int64).remainder(256).to(torch.uint8).reshape(81, 112, 3)
        tensor = image_tensor(raw)
        official = ResNet18_Weights.IMAGENET1K_V1.transforms()(raw.permute(2, 0, 1).contiguous())
        torch.testing.assert_close(tensor, official, rtol=0, atol=0)
        self.assertEqual(tuple(tensor.shape), (3, 224, 224))
        self.assertEqual(available_weights()['sha256'], WEIGHT_SHA256)
        net = TransferCNN(17).eval()
        reference = resnet18(weights=None).eval()
        reference.load_state_dict(official_weights())
        reference.fc = net.backbone.fc
        with torch.no_grad():
            expected = reference(tensor[None])
            observed, gap, trace = net(tensor[None], trace=True)
        torch.testing.assert_close(observed, expected, rtol=1e-6, atol=1e-7)
        self.assertEqual(tuple(gap.shape), (1, 512))
        self.assertEqual([row['shape'][-1] for row in trace], [56, 28, 14, 7])
        self.assertEqual([row['shortcutKind'] for row in trace], ['identity', 'projection', 'projection', 'projection'])

    def test_real_shared_two_phase_and_locked_test(self):
        members, images = {}, {}
        for lane_i, lane in enumerate(('train', 'val', 'test')):
            ident = lane + ':0'
            generated = Image.new('RGB', (18 + lane_i, 16), (155, 71 + lane_i, 90))
            file = io.BytesIO()
            generated.save(file, format='PNG')
            data = file.getvalue()
            members[lane] = [{'sample_id': ident, 'group_id': ident, 'truth': lane_i,
                              'content_hash': hashlib.sha256(data).hexdigest()}]
            images[ident] = base64.b64encode(data).decode()
        run = Run({'datasetVersion': 'S11/analytic', 'splitVersion': 'S11/analytic/holdout',
                   'provenance': 'analytic', 'modelKind': 'transfer', 'members': members})
        try:
            for ident, image in images.items():
                run.ingest(ident, image)
            run.ready()

            def advance():
                candidate = run.prepare(run.revision)
                return run.commit(run.revision, candidate['token'])

            def tensor_digest(model, filter_key):
                return digest({k: v for k, v in model.backbone.state_dict().items() if filter_key(k)})

            def bn_digest(model):
                return digest([m.state_dict() for m in model.modules() if isinstance(m, torch.nn.BatchNorm2d)])

            net = run.active['model']
            backbone = tensor_digest(net, lambda name: not name.startswith('fc.'))
            bn = bn_digest(net)
            self.assertEqual(sum(p.numel() for p in net.parameters() if p.requires_grad), 1539)
            head_only = advance()
            self.assertEqual([g['lr'] for g in head_only['optimizerGroups']], [.001])
            self.assertEqual(head_only['trace']['shape'], [1, 3, 224, 224])
            self.assertEqual(tensor_digest(run.active['model'], lambda name: not name.startswith('fc.')), backbone)
            advance()
            model, old = run.active['model'], run.active['optimizer']
            moment = digest([old.state[p] for p in model.backbone.fc.parameters()])
            two = run.phase_two(run.revision)
            self.assertEqual(two['transferPhase'], 2)
            self.assertEqual([g['lr'] for g in two['optimizerGroups']], [.001, .0001])
            model, new = run.active['model'], run.active['optimizer']
            self.assertEqual(moment, digest([new.state[p] for p in model.backbone.fc.parameters()]))
            self.assertEqual(sum(p.numel() for p in model.parameters() if p.requires_grad), 1539 + 8388608)
            early = tensor_digest(model, lambda name: not name.startswith(('fc.', 'layer4.')))
            upper = tensor_digest(model, lambda name: name.startswith('layer4.'))
            advance()
            self.assertEqual(bn_digest(run.active['model']), bn)
            self.assertEqual(tensor_digest(run.active['model'], lambda name: not name.startswith(('fc.', 'layer4.'))), early)
            self.assertNotEqual(tensor_digest(run.active['model'], lambda name: name.startswith('layer4.')), upper)
            advance()
            sealed = run.seal(run.revision)
            test = run.test(sealed['fingerprint'])
            self.assertEqual(test['metrics']['support'], 1)
            self.assertEqual(test['audit']['before'], test['audit']['after'])
            self.assertEqual(test['audit']['updates'], 0)
        finally:
            run.close()


if __name__ == '__main__':
    unittest.main()
