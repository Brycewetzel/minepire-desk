#!/usr/bin/env python3
import math
import struct
from pathlib import Path

WIDTH, HEIGHT, FRAME_COUNT = 560, 260, 24
PALETTE = [
    (8, 13, 19),
    (17, 28, 37),
    (38, 52, 62),
    (111, 227, 208),
    (207, 172, 115),
    (102, 121, 133),
    (148, 245, 228),
    (30, 65, 68),
]


def line(image, x0, y0, x1, y1, color):
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    step_x = 1 if x0 < x1 else -1
    step_y = 1 if y0 < y1 else -1
    error = dx + dy
    while True:
        if 0 <= x0 < WIDTH and 0 <= y0 < HEIGHT:
            image[y0 * WIDTH + x0] = color
        if x0 == x1 and y0 == y1:
            break
        doubled = 2 * error
        if doubled >= dy:
            error += dy
            x0 += step_x
        if doubled <= dx:
            error += dx
            y0 += step_y


def dot(image, cx, cy, radius, color):
    for y in range(cy - radius, cy + radius + 1):
        for x in range(cx - radius, cx + radius + 1):
            if (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2 and 0 <= x < WIDTH and 0 <= y < HEIGHT:
                image[y * WIDTH + x] = color


def chart_y(value, low=0.18, high=0.82):
    return int(216 - (value - low) / (high - low) * 145)


def make_frame(frame_number):
    image = bytearray([0]) * (WIDTH * HEIGHT)
    for y in range(28, 239):
        for x in range(20, 540):
            image[y * WIDTH + x] = 1

    for y in (70, 110, 150, 190, 230):
        line(image, 176, y, 528, y, 2)
    for x in range(176, 529, 44):
        line(image, x, 38, x, 230, 2)

    center_x, center_y = 99, 133
    for y in range(center_y - 37, center_y + 38):
        for x in range(center_x - 37, center_x + 38):
            distance = math.hypot(x - center_x, y - center_y)
            if distance < 35:
                image[y * WIDTH + x] = 7 if distance < 32 else 3

    previous = None
    for step in range(121):
        angle = step * math.tau / 120
        orbit_x = center_x + math.cos(angle) * 68
        orbit_y = center_y + math.sin(angle) * 27
        rotated_y = (orbit_y - center_y) * 0.78 - (orbit_x - center_x) * 0.34 + center_y
        point = (int(orbit_x), int(rotated_y))
        if previous:
            line(image, previous[0], previous[1], point[0], point[1], 5)
        previous = point

    orbit_angle = frame_number * math.tau / FRAME_COUNT
    ship_x = int(center_x + math.cos(orbit_angle) * 68)
    ship_y = int(center_y + math.sin(orbit_angle) * 27)
    dot(image, ship_x, ship_y, 4, 4)
    dot(image, ship_x, ship_y, 2, 6)

    average_points = []
    high_points = []
    low_points = []
    for index in range(36):
        position = index / 35
        trend = 0.38 + position * 0.22
        wave = 0.09 * math.sin(index * 0.65) + 0.035 * math.sin(index * 1.7)
        average = max(0.24, min(0.78, trend + wave))
        x = 178 + index * 10
        average_points.append((x, chart_y(average)))
        high_points.append((x, chart_y(min(0.84, average + 0.13 + 0.025 * math.sin(index)))))
        low_points.append((x, chart_y(max(0.16, average - 0.12 - 0.02 * math.cos(index)))))

    for points, color in ((high_points, 4), (low_points, 5), (average_points, 3)):
        for start, end in zip(points, points[1:]):
            line(image, *start, *end, color)

    scan_x = 178 + (frame_number * 16) % 352
    line(image, scan_x, 39, scan_x, 230, 5)
    sample_index = min(35, max(0, round((scan_x - 178) / 10)))
    dot(image, *average_points[sample_index], 4, 7)
    dot(image, *average_points[sample_index], 2, 6)

    for x in range(28, 80, 8):
        line(image, x, 38, x + 3, 38, 3 if x < 60 else 4)
    return image


def make_inventory_frame(frame_number):
    image = bytearray([0]) * (WIDTH * HEIGHT)
    for y in range(28, 239):
        for x in range(20, 540):
            image[y * WIDTH + x] = 1

    for y in range(63, 225, 40):
        line(image, 34, y, 526, y, 2)

    crate_positions = [
        (60, 92, 82, 74),
        (164, 67, 82, 99),
        (268, 109, 82, 57),
        (372, 82, 82, 84),
    ]
    for index, (x, y, width, height) in enumerate(crate_positions):
        pulse = (frame_number + index * 6) % FRAME_COUNT
        edge = 6 if pulse < 8 else 3
        for offset in range(0, width - 8, 8):
            line(image, x + offset, y, x + offset + 4, y, 4)
        line(image, x, y, x, y + height, edge)
        line(image, x + width, y, x + width, y + height, edge)
        line(image, x, y + height, x + width, y + height, edge)
        line(image, x, y, x + width, y, edge)
        line(image, x + 12, y + 15, x + width - 12, y + 15, 2)
        line(image, x + 12, y + height - 14, x + width - 12, y + height - 14, 2)
        line(image, x + width // 2, y + 16, x + width // 2, y + height - 15, 2)
        dot(image, x + width // 2, y + height // 2, 4, edge)

    beam_x = 34 + (frame_number * 20) % 492
    line(image, beam_x, 49, beam_x, 230, 3)
    dot(image, beam_x, 49, 3, 6)
    line(image, beam_x - 8, 51, beam_x + 8, 51, 6)

    for index in range(32):
        x = 70 + index * 13
        bar_height = 12 + int((0.5 + 0.5 * math.sin(index * 0.46 + frame_number * 0.12)) * 30)
        line(image, x, 246, x, 246 - bar_height, 3 if index < 23 else 4)
    return image


def encode_lzw(pixels):
    minimum_size = 3
    clear_code = 1 << minimum_size
    end_code = clear_code + 1
    code_size = minimum_size + 1
    next_code = end_code + 1
    dictionary = {bytes([index]): index for index in range(clear_code)}
    output = bytearray()
    accumulator = 0
    bit_count = 0

    def emit(code):
        nonlocal accumulator, bit_count
        accumulator |= code << bit_count
        bit_count += code_size
        while bit_count >= 8:
            output.append(accumulator & 255)
            accumulator >>= 8
            bit_count -= 8

    emit(clear_code)
    if pixels:
        prefix = bytes([pixels[0]])
        for pixel in pixels[1:]:
            symbol = bytes([pixel])
            combined = prefix + symbol
            if combined in dictionary:
                prefix = combined
                continue
            emit(dictionary[prefix])
            if next_code < 4096:
                dictionary[combined] = next_code
                next_code += 1
                if next_code > 1 << code_size and code_size < 12:
                    code_size += 1
            else:
                emit(clear_code)
                dictionary = {bytes([index]): index for index in range(clear_code)}
                code_size = minimum_size + 1
                next_code = end_code + 1
            prefix = symbol
        emit(dictionary[prefix])
    emit(end_code)
    if bit_count:
        output.append(accumulator & 255)
    return bytes(output)


def subblocks(data):
    chunks = [bytes([len(data[index:index + 255])]) + data[index:index + 255]
              for index in range(0, len(data), 255)]
    return b"".join(chunks) + b"\x00"


def create_gif(path, frame_renderer=make_frame):
    header = bytearray(b"GIF89a")
    header.extend(struct.pack("<HH", WIDTH, HEIGHT))
    header.extend((0xF2, 0, 0))
    header.extend(bytes(channel for color in PALETTE for channel in color))
    header.extend(b"!\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00")

    for frame_number in range(FRAME_COUNT):
        header.extend(b"!\xf9\x04\x00")
        header.extend(struct.pack("<H", 8))
        header.extend(b"\x00\x00")
        header.extend(b"\x2c")
        header.extend(struct.pack("<HHHH", 0, 0, WIDTH, HEIGHT))
        header.append(0)
        header.append(3)
        header.extend(subblocks(encode_lzw(frame_renderer(frame_number))))
    header.append(0x3B)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header)


if __name__ == "__main__":
    asset_path = Path(__file__).resolve().parents[1] / "docs/assets"
    create_gif(asset_path / "market-pulse.gif")
    create_gif(asset_path / "inventory-scanner.gif", make_inventory_frame)
