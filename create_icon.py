import os
from PIL import Image, ImageDraw

os.makedirs('assets', exist_ok=True)
size = (256, 256)
img = Image.new('RGBA', size, (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

# Soft Badge Background
draw.ellipse([8, 8, 248, 248], fill=(254, 243, 199, 255), outline=(245, 158, 11, 255), width=6)

# Hamster Ears (Dark brown outer with rosy inner)
draw.ellipse([34, 22, 92, 84], fill=(90, 43, 32, 255))
draw.ellipse([46, 32, 80, 74], fill=(214, 125, 113, 255))

draw.ellipse([164, 22, 222, 84], fill=(90, 43, 32, 255))
draw.ellipse([176, 32, 210, 74], fill=(214, 125, 113, 255))

# Golden Head & Body Base
draw.ellipse([28, 48, 228, 234], fill=(190, 94, 48, 255))

# Dark Brown Crown on top of head
draw.ellipse([78, 44, 178, 110], fill=(90, 43, 32, 255))

# Huge Chubby White Cheeks (extending out like in reference photo)
draw.ellipse([16, 110, 138, 210], fill=(251, 243, 237, 255))
draw.ellipse([118, 110, 240, 210], fill=(251, 243, 237, 255))

# Fluffy White Center Muzzle & Big Belly
draw.ellipse([54, 125, 202, 234], fill=(251, 243, 237, 255))

# Soft Rosy Cheeks
draw.ellipse([34, 138, 76, 170], fill=(255, 107, 139, 140))
draw.ellipse([180, 138, 222, 170], fill=(255, 107, 139, 140))

# Glossy Beady Black Eyes with double catchlights
draw.ellipse([64, 102, 94, 132], fill=(12, 12, 12, 255))
draw.ellipse([70, 106, 80, 116], fill=(255, 255, 255, 255))
draw.ellipse([82, 118, 88, 124], fill=(255, 255, 255, 255))

draw.ellipse([162, 102, 192, 132], fill=(12, 12, 12, 255))
draw.ellipse([168, 106, 178, 116], fill=(255, 255, 255, 255))
draw.ellipse([180, 118, 186, 124], fill=(255, 255, 255, 255))

# Cute Pink Nose
draw.polygon([(128, 134), (119, 124), (137, 124)], fill=(241, 162, 162, 255))

# Smile Curve
draw.arc([114, 128, 128, 140], start=0, end=180, fill=(180, 80, 80, 255), width=3)
draw.arc([128, 128, 142, 140], start=0, end=180, fill=(180, 80, 80, 255), width=3)

# Little Front Paws with Tiny Fingers held at chest
draw.ellipse([98, 165, 120, 190], fill=(241, 162, 162, 255))
draw.ellipse([136, 165, 158, 190], fill=(241, 162, 162, 255))

# Little Pink Feet at bottom
draw.ellipse([58, 220, 92, 238], fill=(241, 162, 162, 255))
draw.ellipse([164, 220, 198, 238], fill=(241, 162, 162, 255))

img.save('assets/icon.png', 'PNG')
img.save('assets/icon.ico', format='ICO', sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
print('Icon re-generated!')
