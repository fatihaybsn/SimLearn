"""S11 / O20 official ResNet18 and two-phase frozen transfer runtime."""
import copy
import hashlib
import os
from functools import lru_cache
from pathlib import Path

import torch
from torch import nn

from cnn import RECIPE
from preprocess import generator

WEIGHT_SHA256 = 'f37072fd47e89c5e827621c5baffa7500819f7896bbacec160b1a16c560e07ec'
WEIGHT_ID = 'ResNet18_Weights.IMAGENET1K_V1'
RECIPE_ID = 'resnet18-imagenet1k-v1/torchvision-cpu'
STATISTICS = {'recipeId': RECIPE_ID, 'countPerChannel': None, 'mean': [.485, .456, .406], 'std': [.229, .224, .225],
              'origin': WEIGHT_ID}
HEAD_LR, LAYER4_LR = .001, .0001


@lru_cache(maxsize=1)
def read_weights(name, size, mtime):
    path = Path(name)
    with path.open('rb') as stream:
        actual = hashlib.file_digest(stream, 'sha256').hexdigest()
    if actual != WEIGHT_SHA256:
        raise ValueError('O20 · ResNet18 IMAGENET1K_V1 SHA-256 uyuşmuyor.')
    return torch.load(path, weights_only=True, map_location='cpu')


def official_weights():
    filename = os.environ.get('SIMLEARN_RESNET18_WEIGHTS')
    if not filename or not Path(filename).is_file():
        raise ValueError('O20 · Resmi ResNet18 IMAGENET1K_V1 ağırlık dosyası bağlı değil.')
    path = Path(filename).resolve()
    stat = path.stat()
    return read_weights(str(path), stat.st_size, stat.st_mtime_ns)


def vision():
    try:
        from torchvision.models import ResNet18_Weights, resnet18
    except ImportError as exc:
        raise ValueError('O20 · Torchvision CPU bağımlılığı gerekli.') from exc
    return ResNet18_Weights.IMAGENET1K_V1, resnet18


@lru_cache(maxsize=1)
def transform():
    supported, _ = vision()
    return supported.transforms()


def image_tensor(pixels):
    recipe = transform()
    result = recipe(pixels.permute(2, 0, 1).contiguous())
    if tuple(result.shape) != (3, 224, 224):
        raise ValueError('O05 · ResNet18 giriş şekli uyuşmuyor.')
    return result


class TransferCNN(nn.Module):
    def __init__(self, seed, phase=1):
        super().__init__()
        _, build = vision()
        self.backbone = build(weights=None)
        self.backbone.load_state_dict(official_weights())
        self.backbone.fc = nn.Linear(512, 3)
        nn.init.xavier_normal_(self.backbone.fc.weight, generator=generator(seed, 'S11/head-init'))
        nn.init.zeros_(self.backbone.fc.bias)
        self.set_phase(phase)

    def set_phase(self, phase):
        if phase not in (1, 2):
            raise ValueError('O20 · Transfer fazı 1 veya 2 olmalı.')
        self.phase = phase
        for param in self.backbone.parameters():
            param.requires_grad_(False)
        for param in self.backbone.fc.parameters():
            param.requires_grad_(True)
        if phase == 2:
            for module in self.backbone.layer4.modules():
                if not isinstance(module, nn.BatchNorm2d):
                    for param in module.parameters(recurse=False):
                        param.requires_grad_(True)
        self.train(True)

    def train(self, mode=True):
        super().train(mode)
        self.backbone.eval()
        self.backbone.fc.train(mode)
        if mode and self.phase == 2:
            self.backbone.layer4.train()
        for module in self.backbone.modules():
            if isinstance(module, nn.BatchNorm2d):
                module.eval()
        return self

    def track_weight(self):
        return self.backbone.fc.weight

    def running_count(self):
        return int(self.backbone.bn1.num_batches_tracked)

    def parameter_groups(self):
        head = list(self.backbone.fc.parameters())
        groups = [{'params': head, 'lr': HEAD_LR, 'name': 'head'}]
        if self.phase == 2:
            groups.append({'params': [p for p in self.backbone.layer4.parameters() if p.requires_grad],
                           'lr': LAYER4_LR, 'name': 'layer4_non_bn'})
        return groups

    def optimizer(self, previous=None):
        selected = torch.optim.AdamW(self.parameter_groups(), betas=tuple(RECIPE['betas']),
                                     eps=RECIPE['epsilon'], weight_decay=RECIPE['weight_decay'], foreach=False)
        if previous is not None:
            for param in self.backbone.fc.parameters():
                if param in previous.state:
                    selected.state[param] = copy.deepcopy(previous.state[param])
        return selected

    def forward(self, tensor, trace=False):
        any_layer = self.backbone
        hidden = any_layer.maxpool(any_layer.relu(any_layer.bn1(any_layer.conv1(tensor))))
        observed = []
        for i, layer in enumerate((any_layer.layer1, any_layer.layer2, any_layer.layer3, any_layer.layer4), start=1):
            entry = hidden
            if trace:
                first = layer[0]
                branch = first.bn2(first.conv2(first.relu(first.bn1(first.conv1(hidden)))))
                shortcut = first.downsample(hidden) if first.downsample else hidden
                merged = first.relu(branch + shortcut)
                hidden = layer[1](merged)
                observed.append({'layer_id': f'layer{i}', 'shape': list(hidden.shape), 'poolShape': list(hidden.shape),
                                 'inputShape': list(entry.shape), 'z': float(branch[0, 0, 0, 0].detach()),
                                 'shortcut': float(shortcut[0, 0, 0, 0].detach()),
                                 'normalized': float(merged[0, 0, 0, 0].detach()),
                                 'runningMean': float(first.bn2.running_mean[0]),
                                 'runningVariance': float(first.bn2.running_var[0]),
                                 'shortcutKind': 'projection' if first.downsample else 'identity'})
            else:
                hidden = layer(hidden)
        gap = torch.flatten(any_layer.avgpool(hidden), 1)
        return any_layer.fc(gap), gap, observed


def available_weights():
    try:
        weights, _ = vision()
        official_weights()
        return {'available': True, 'id': WEIGHT_ID, 'sha256': WEIGHT_SHA256, 'url': weights.url}
    except (ValueError, RuntimeError, OSError) as error:
        return {'available': False, 'id': WEIGHT_ID, 'error': str(error), 'sha256': WEIGHT_SHA256}
