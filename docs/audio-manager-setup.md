# Audio Manager setup

The site already has a Supabase project. Run `supabase/audio-manager.sql` once in that project's SQL editor.

Configure these Sites runtime secrets after the SQL succeeds:

```text
SUPABASE_URL=https://afqefjnmkhscmenuqvqb.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your Supabase service-role secret
SUPABASE_AUDIO_BUCKET=cwe-pinyin-audio
AUDIO_MANAGER_ADMIN_EMAILS=liuyc0802@gmail.com
```

`SUPABASE_SERVICE_ROLE_KEY` is server-only. Never add it to client code, `.openai/hosting.json`, or a committed `.env` file. The browser only receives short-lived URLs for the active audio version.

After one deployment with these routes and secrets, open `/admin/audio`. New raw uploads, restores, and version switches update Supabase immediately and do not require another build or deployment.

## Static pinyin library denoise

Student playback never runs denoise code. Process the static library before a release with the conservative local `ffmpeg` pipeline:

```bash
node scripts/denoise-pinyin-audio.mjs --sample
```

This creates 20 A/B sample pairs in `work/audio-denoise/original` and `work/audio-denoise/processed`, plus `/tmp/pinyin-denoise-report.tsv`. It uses only a 70 Hz high-pass, `afftdn=nr=8`, and a -1.5 dBFS safety cap. No silence trimming, heavy compressor, low-pass filter, or AI speech enhancement is used.

After listening to the samples, run the full non-destructive pass:

```bash
node scripts/denoise-pinyin-audio.mjs --all
```

Only after every file passes the TSV validation may an operator promote the processed directory. This is intentionally explicit because it replaces the static release assets:

```bash
node scripts/denoise-pinyin-audio.mjs --all --promote --confirm-promote
```

Promotion preserves file names and relative URLs and renames the former library to `public/audio/pinyin-v2-original-backup`. Newly imported static recordings should run through this same script before being released.
