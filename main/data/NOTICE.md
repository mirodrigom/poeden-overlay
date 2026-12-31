# Recognition data

What the overlay compares the screen with, to know which items the player sees. It does not have any capture of the player.

- `windows.json.gz`: the special tabs of the stash with the place of each item, the digits of the game, and part of the Ritual window.
- `items.json.gz`: how the items of Path of Exile 2 look, small.
- `rumours.json.gz`: how the texts of the island rumours look, and the ends of the title bar of their panel.

They are made from the data of [poe2pricer](https://github.com/meshkov/poe2pricer), and part of the second one comes from [poe2-ritual-checker](https://github.com/Dev-Jahn/poe2-ritual-checker). The code of `main/src/screen-prices` adapts how they recognize the items. The list of modifiers in `renderer/src/web/stash-search/stash-mods.json` and the island of each rumour in `renderer/src/web/rumours/rumours.ts` are also from poe2pricer.

The pictures and the texts of the game are property of Grinding Gear Games.

## poe2pricer

```
MIT License

Copyright (c) 2026 saxe78

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## poe2-ritual-checker

```
MIT License

Copyright (c) 2026 Dev-Jahn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

This license applies to original project code. Game artwork, item text and
third-party dependencies retain their respective rights and licenses.
```
