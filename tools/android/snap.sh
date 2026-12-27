#!/bin/bash
# snap.sh NAME  Saves the emulator's screen as /tmp/NAME.png at 432 x 912. To tap a spot in it, multiply by 2.5: $ADB shell input tap X Y
. "$(dirname "$0")/env.sh"; timeout 40 $ADB exec-out screencap -p > /tmp/$1.png && python3 -c "
from PIL import Image
Image.open('/tmp/$1.png').convert('RGB').resize((432,912)).save('/tmp/$1.png')"
