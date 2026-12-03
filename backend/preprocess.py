"""O31 and the versioned S02 geometry, shared by fit, train, val and test."""
import base64
import hashlib
import io
import math

import torch
from PIL import Image, ImageOps

RECIPE_ID = 'rgb64-triangle-centers-v1'
SIZE = 64


def decode(data, expected_hash, orientation=None):
    if hashlib.sha256(data).hexdigest() != expected_hash:
        raise ValueError('O31 · Kare SHA-256 uyuşmuyor.')
    with Image.open(io.BytesIO(data)) as source:
        if source.format not in ('JPEG', 'PNG'):
            raise ValueError('O31 · JPEG veya PNG gerekli.')
        if source.width * source.height > 20_000_000:
            raise ValueError('O31 · En fazla 20 megapiksel destekleniyor.')
        observed = source.getexif().get(274, 1)
        if observed not in range(1, 9) or (orientation is not None and orientation != observed):
            raise ValueError('O31 · EXIF yönü ve manifest uyuşmuyor.')
        image = ImageOps.exif_transpose(source)
        if ('A' in image.getbands() or 'transparency' in image.info) and image.convert('RGBA').getchannel('A').getextrema() != (255, 255):
            raise ValueError('O31 · Saydam piksel var.')
        picture = image.convert('RGB')
        pixels = torch.frombuffer(bytearray(picture.tobytes()), dtype=torch.uint8)
        return pixels.view(picture.height, picture.width, 3), observed


def decode_upload(encoded, expected_hash, orientation=None):
    return decode(base64.b64decode(encoded, validate=True), expected_hash, orientation)


def weights(source, target):
    ratio, radius = source / target, max(1, source / target)
    result = torch.zeros((target, source), dtype=torch.float64)
    for j in range(target):
        center = (j + .5) * ratio - .5
        taps = [(i, 1 - abs(i - center) / radius)
                for i in range(max(0, math.ceil(center - radius)), min(source - 1, math.floor(center + radius)) + 1)]
        total = sum(weight for _, weight in taps)
        for i, weight in taps:
            result[j, i] = weight / total
    return result


def fit_geometry(pixels):
    height, width, _ = pixels.shape
    scale = SIZE / max(height, width)
    out_h, out_w = (max(1, math.floor(n * scale + .5)) for n in (height, width))
    xw, yw = weights(width, out_w), weights(height, out_h)
    rgb = pixels.permute(2, 0, 1).to(torch.float64)
    fitted = torch.floor(yw @ (rgb @ xw.T) + .5).clamp_(0, 255)
    y, x = (SIZE - out_h) // 2, (SIZE - out_w) // 2
    padded = torch.full((3, SIZE, SIZE), 128, dtype=torch.uint8)
    padded[:, y:y + out_h, x:x + out_w] = fitted.to(torch.uint8)
    return padded, [x, y, SIZE - out_w - x, SIZE - out_h - y]


def generator(seed, domain):
    scoped = hashlib.sha256(f'{seed}:{domain}'.encode()).digest()
    return torch.Generator(device='cpu').manual_seed(int.from_bytes(scoped[:8], 'little'))


def augment(pixels, seed, epoch, sample_id, probability, interval):
    flip_draw, light_draw = torch.rand(2, dtype=torch.float64, generator=generator(
        seed, f'augmentation/{epoch}/{sample_id}')).tolist()
    flip = flip_draw < probability
    light = interval[0] + light_draw * (interval[1] - interval[0])
    source = torch.flip(pixels, [1]) if flip else pixels
    adjusted = torch.floor(source.to(torch.float64) * light + .5).clamp_(0, 255).to(torch.uint8)
    return adjusted, {'flip': flip, 'brightness': light, 'draws': [flip_draw, light_draw]}


def fit_statistics(images):
    totals = torch.zeros(3, dtype=torch.float64)
    squares = totals.clone()
    count = 0
    for image in images:
        unit = image.to(torch.float64).flatten(1) / 255
        totals += unit.sum(1)
        squares += unit.square().sum(1)
        count += unit.shape[1]
    if count == 0:
        raise ValueError('O05 · Train istatistiği için kare gerekli.')
    means = totals / count
    std = (squares / count - means.square()).clamp_min_(0).sqrt()
    return {'recipeId': RECIPE_ID, 'countPerChannel': count, 'mean': means.tolist(), 'std': std.tolist()}


def normalize(image, statistics, dtype):
    means = torch.tensor(statistics['mean'], dtype=torch.float64).view(3, 1, 1)
    std = torch.tensor(statistics['std'], dtype=torch.float64).clamp_min_(1e-6).view(3, 1, 1)
    return ((image.to(torch.float64) / 255 - means) / std).to(dtype)
