# Meditation Sound Studio

![Image](showcase.png)

Meditation Sound Studio is a Windows desktop app for creating meditation, focus, and relaxation audio using layered noise, binaural beats, and audio loops. It supports editable presets, live preview, and exporting sessions to audio files.

# Features

- Layered session creator with Noise, Binaural Beats and Audio Loops.
- Live preview.
- Editable preset files.
- Export support for MP3, WAV, and AIFF.

# Portable Layout

A portable release is structured like this:

```text
Meditation Sound Studio.exe
config/
  last-state.json
  portable-layout.json
  webview2/
exported/
presets/
  noise/
  binaural-beats/
  audio-loops/
README.txt
```

The app stores its current session in `config/last-state.json`.

Default exported audio files are written to `exported/` unless another output folder is selected.

Editable preset files are stored in `presets/` using separate folders for each preset type.

# Releases

Download the Windows portable package from the GitHub Releases page, extract it, and run:

```text
Meditation Sound Studio.exe
```

The portable package does not require installation.

# License

This project is licensed under the MIT License. See the `LICENSE` file for details.
