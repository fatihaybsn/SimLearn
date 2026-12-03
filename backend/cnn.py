"""S06 topology, S09 optimizer and live float32 operator traces."""
import hashlib
import json
from pathlib import Path

import torch
from torch import nn

from preprocess import generator

ASSETS = Path(__file__).resolve().parents[1] / 'scenes' / 'simlearn-cnn' / 'assets'
SCENARIOS = {row['id']: row for row in json.loads((ASSETS / 'scenarios.json').read_text(encoding='utf-8'))['scenarios']}
ARCH = SCENARIOS['S06']['example_data']['architecture']
RECIPE = SCENARIOS['S09']['example_data']['training_config']
SELECTION = SCENARIOS['S10']['initial_conditions']
AUGMENT = next(row['parameters'] for row in json.loads((ASSETS / 'mechanisms.json').read_text(encoding='utf-8'))['mechanisms'] if row['id'] == 'M06')
DTYPE = torch.float32
torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)


class ScratchCNN(nn.Module):
    def __init__(self, seed):
        super().__init__()
        self.blocks = nn.ModuleList()
        bn = ARCH['batchnorm']
        for row in ARCH['blocks']:
            pool = row['pool']
            self.blocks.append(nn.Sequential(
                nn.Conv2d(row['in_channels'], row['out_channels'], row['kernel_size'], stride=row['stride'],
                          padding=row['padding'], dilation=row['dilation'], groups=row['groups'], bias=row['bias']),
                nn.BatchNorm2d(row['out_channels'], eps=bn['epsilon'], momentum=bn['momentum']),
                nn.ReLU(),
                nn.MaxPool2d(pool['kernel_size'], stride=pool['stride'], padding=pool['padding']),
            ))
        self.head = nn.Linear(ARCH['head']['in_features'], ARCH['head']['out_features'], bias=ARCH['head']['bias'])
        init = generator(seed, 'init')
        for block in self.blocks:
            nn.init.kaiming_normal_(block[0].weight, mode='fan_in', nonlinearity='relu', generator=init)
        nn.init.xavier_normal_(self.head.weight, gain=1, generator=init)
        nn.init.zeros_(self.head.bias)

    def track_weight(self):
        return self.blocks[0][0].weight

    def running_count(self):
        return int(self.blocks[0][1].num_batches_tracked)

    def forward(self, tensor, trace=False):
        observed = []
        result = tensor
        for index, (conv, norm, activation, pool) in enumerate(self.blocks):
            z = conv(result)
            normalized = norm(z)
            after = pool(activation(normalized))
            if trace:
                entry = {'layer_id': f'conv{index + 1}', 'shape': list(z.shape),
                         'poolShape': list(after.shape), 'z': float(z[0, 0, 0, 0].detach()),
                         'normalized': float(normalized[0, 0, 0, 0].detach()),
                         'runningMean': float(norm.running_mean[0]), 'runningVariance': float(norm.running_var[0])}
                if index == 0:
                    padded = nn.functional.pad(result[0], [1, 0, 1, 0])
                    entry.update(inputs=padded[:, :3, :3].detach().flatten().tolist(),
                                 filter=conv.weight[0].detach().flatten().tolist(), coordinate=[0, 0, 0, 0])
                observed.append(entry)
            result = after
        gap = result.mean(dim=(2, 3))
        logits = self.head(gap)
        return logits, gap, observed


def optimizer_for(model):
    decay = [model.head.weight, *[block[0].weight for block in model.blocks]]
    decay_ids = {id(param) for param in decay}
    rest = [param for param in model.parameters() if id(param) not in decay_ids]
    return torch.optim.AdamW([{'params': decay, 'weight_decay': RECIPE['weight_decay']},
                             {'params': rest, 'weight_decay': 0}],
                            lr=RECIPE['lr'], betas=tuple(RECIPE['betas']), eps=RECIPE['epsilon'], foreach=False)


def digest(value):
    encoder = hashlib.sha256()

    def visit(item):
        if torch.is_tensor(item):
            encoder.update(json.dumps([str(item.dtype), list(item.shape)], separators=(',', ':')).encode())
            contiguous = item.detach().cpu().contiguous().reshape(-1).view(torch.uint8)
            try:
                raw = contiguous.numpy().tobytes()
            except RuntimeError:
                raw = bytes(contiguous.tolist())
            encoder.update(raw)
        elif isinstance(item, dict):
            for key in sorted(item, key=str):
                visit(key)
                visit(item[key])
        elif isinstance(item, (list, tuple)):
            encoder.update(f'[{len(item)}]'.encode())
            for element in item:
                visit(element)
        else:
            encoder.update(json.dumps(item, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode())
            encoder.update(b'\0')

    visit(value)
    return 'sha256:' + encoder.hexdigest()


def macro_f1(rows):
    classes = range(3)
    matrix = [[0] * 3 for _ in classes]
    for row in rows:
        matrix[row['y_true']][row['y_pred']] += 1
    scores = []
    for k in classes:
        denom = sum(matrix[k]) + sum(row[k] for row in matrix)
        scores.append(2 * matrix[k][k] / denom if denom else 0)
    return {'matrix': matrix, 'macroF1': sum(scores) / 3,
            'accuracy': sum(matrix[k][k] for k in classes) / len(rows), 'support': len(rows)}
