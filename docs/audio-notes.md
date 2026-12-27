# Local audio notes on Windows

Open **Settings → Audio notes**. Audio is off by default. This first increment supports one recording input at a time and English transcription after Stop. ChatGPT stays the default chat provider.

## Set up local transcription

1. Obtain a trusted Windows CPU build of [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases) containing whisper-cli.exe and its matching DLLs. Use a version supporting WAV on standard input. Obtain [ggml-base.en.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-base.en.bin) separately.
2. Open **%APPDATA%\Context Overlay** in File Explorer, create a folder called **speech**, and place the executable, its DLLs and ggml-base.en.bin directly inside. The files stay outside the repository. The app checks for both files before it opens an input. It never installs a model or uses an online transcription fallback.
3. In Windows microphone privacy settings, allow desktop apps to access audio inputs. Choose the default recording device or use **Refresh inputs**. Windows may hide device names until permission has been granted. For system sound use an enabled Stereo Mix or loopback recording device provided by your driver. If none is exposed, this version supports microphone input only on that machine. Choose the intended input in Windows sound settings if input names are hidden.

## Record and review

Obtain permission from everyone involved, check the consent box and press **Start**. Keep the settings window in focus at 90% opacity or higher. The recording indicator shows elapsed time. **Pause** releases the input and retains buffered audio in memory. **Resume** opens the input again. **Stop** releases the device and transcribes locally. At five minutes the session stops automatically. **Discard** cancels the current recording or worker. Switching windows, closing settings, minimizing, quitting or losing a device discards an unfinished session.

Review and edit the transcript. Later successful clips append to the text until you clear it or quit. **Copy for manual sharing** puts the reviewed text on the Windows clipboard, which may retain history or sync. Paste into your chosen conversation and send it manually. The audio panel has no automatic ChatGPT submission. Other opt-in selection features operate independently in allowed applications.

Audio is processed in a 16 kHz mono AudioWorklet, capped at 4.8 million samples. The app passes WAV through a pipe to a single local process with a two-minute timeout and bounded output. No recording file is created. The app discards audio on failure. Engine file presence alone does not establish that a model can load. Check the build, runtime dependencies and model if transcription fails.

## Verification

Run npm run build and npm run test:audio on an interactive Windows desktop. The test uses a generated stream and a temporary executable that checks WAV framing and returns a fixed transcript. It tests consent rejection, pause/resume, track release, failure, transcript review and settings closure without using a personal microphone or live chat. Real-device speech recognition and driver compatibility need separate acceptance testing.
