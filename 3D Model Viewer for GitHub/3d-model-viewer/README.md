# 3D Model Viewer for Claude

An extension for the Claude desktop app that lets you spin, zoom and browse all the 3D models in a folder on your computer. Looking at a model doesn't use any Claude tokens.

![The viewer showing a white armored character on a turntable, with a list of models on the left](docs/screenshot.png)

## Install

You need the [Claude desktop app](https://claude.ai/download). The extension was made for Windows. It should also run on Mac, but that hasn't been tested.

1. Download [**3D-Model-Viewer.mcpb**](3D-Model-Viewer.mcpb). On the page that opens, click the download button (**Download raw file**).
2. In the Claude app, open **Settings**, click **Desktop app**, then **Manage** next to **Extensions**. Older versions show **Extensions** directly in Settings.
3. Click **Advanced settings**, then **Install Extension…**, and pick the file you downloaded. Double-clicking the file or adding it on the Plugins page may not work.
4. Choose the folder that holds your 3D models.
5. Make sure the extension is switched on, and set its permission to **Always allow**.

To update, remove the old version, fully close and reopen Claude, then install the new file the same way.

## Open the viewer

The Claude app has to be running. Then do any of these:

- Go to <http://localhost:47615> in your browser. You can bookmark it.
- Download the [shortcut for Windows](shortcut) and double-click it.
- Ask Claude to "open my 3D model viewer" or "show me *model name* in the viewer". This uses a few tokens.

If your browser offers **Add to desktop** in the viewer, that gives it its own icon.

## What it does

- Lists every model in your folder and the folders inside it, with search and small pictures
- Drag to turn, scroll to zoom, right-drag to move
- Spin at any speed in either direction
- Plays animations saved in the model
- Glow for parts that give off light, and five background colors
- **Turn upright** for models that open lying down
- **Hide from list** for files you don't want to see (this doesn't delete them)
- **Save picture** of the current view
- New and changed models appear by themselves within a few seconds

## File types

GLB, GLTF, VRM, FBX, OBJ, STL, PLY, 3MF, DAE, 3DS, USD (USDZ, USDA, USDC), AMF, VOX, KMZ, WRL and PCD.

Files made for one program only, such as `.blend`, `.max`, `.ma` and `.c4d`, need to be exported from that program first. GLB is the best choice.

## If something looks wrong

| Problem | What to do |
| --- | --- |
| The page doesn't load | Open the Claude app and check that the extension is switched on. Right after installing, fully close Claude and open it again. |
| The list is empty | Check the models folder in the extension's settings. Files whose names start with `_` are skipped. |
| Colors are missing | Keep the picture, `.mtl` or `.bin` files in the same folder as the model. |
| The model is lying down | Click **Turn upright** until it stands. The viewer remembers. |

## Privacy

Your models stay on your computer. The viewer only answers to your own computer, only reads model files and their pictures from the folder you choose, and never changes or deletes anything.

## Build it yourself

You need [Node.js](https://nodejs.org) 20.6 or newer.

```
npm install
npm run build
```

This makes a new `3D-Model-Viewer.mcpb`.

| Folder | What's in it |
| --- | --- |
| `server` | Finds the models and serves the viewer on your computer |
| `viewer` | The viewer page: `stage.js` shows the model, `formats.js` opens each file type, `shelf.js` is the list |

## License

[MIT](LICENSE). It includes three.js and other open-source libraries, listed in [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).

This is a community project. It isn't made or endorsed by Anthropic.
