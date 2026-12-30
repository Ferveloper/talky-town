// Edits the recorded WebM: burns the subtitles, mixes the voices and the music, and writes an H.264
// MP4 (under 20 MB) and a GIF excerpt (under 3 MB).
// Usage: node apps/web/e2e/capture/convert.mjs [video.webm] [music.mp3]
// Needs an ffmpeg with libx264 and libass: the one on PATH, or FFMPEG=<full path to the binary>.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import process from "node:process";

const input = resolve(process.argv[2] ?? "test-results/walkthrough.webm");
const music = process.argv[3] && resolve(process.argv[3]);
const folder = dirname(input);
const name = basename(input).replace(/\.webm$/i, "");
const file = (extension) => join(folder, name + extension);
const ffmpeg = process.env.FFMPEG ?? "ffmpeg";
const MB = 1024 * 1024;

/** Loudness targets in LUFS. The music also drops about 10 dB while somebody speaks. */
const VOICE = -16;
const MUSIC = -21;

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** Runs in the folder of the video: the subtitles filter cannot take a Windows path. */
function run(args, level = "error") {
  const result = spawnSync(
    ffmpeg,
    ["-hide_banner", "-nostdin", "-loglevel", level, "-y", ...args],
    {
      cwd: folder,
      encoding: "utf8",
      maxBuffer: 64 * MB,
    },
  );
  if (result.error) fail(`Cannot run ${ffmpeg}: ${result.error.message}`);
  if (result.status !== 0) fail(`ffmpeg failed with status ${result.status}\n${result.stderr}`);
  return result.stderr;
}

/** Tries each setting until the file fits. */
function fit(output, limit, settings, args) {
  for (const setting of settings) {
    run(args(setting));
    const bytes = statSync(output).size;
    if (bytes < limit) {
      process.stdout.write(`${output}: ${(bytes / MB).toFixed(2)} MB\n`);
      return;
    }
  }
  fail(`${output} does not fit in ${limit / MB} MB`);
}

/** Gain in dB that takes some audio files, heard as one, to a loudness. */
function gain(files, target) {
  const inputs = files.flatMap((path) => ["-i", path]);
  const joined = files.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono[a${i}]`);
  const labels = files.map((_, i) => `[a${i}]`).join("");
  const graph = `${joined.join(";")};${labels}concat=n=${files.length}:v=0:a=1,ebur128`;
  const report = run([...inputs, "-filter_complex", graph, "-f", "null", "-"], "info");
  const measured = Number(report.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s)/)?.[1]);
  if (!Number.isFinite(measured)) fail(`Cannot measure the loudness of ${files[0]}`);
  return (target - measured).toFixed(2);
}

for (const path of [input, file(".json"), ...(music ? [music] : [])]) {
  if (!existsSync(path)) fail(`${path} not found`);
}
const { narration, end, gif, cues } = JSON.parse(readFileSync(file(".json"), "utf8"));

// 1. Subtitles: one line of yellow letters with a black border and no box. The avatar speaks in blue.
const time = (ms) => {
  const hundredths = Math.round(ms / 10);
  const two = (value) => String(value).padStart(2, "0");
  const seconds = Math.floor(hundredths / 100);
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}.${two(hundredths % 100)}`;
};
const style = (id, colour) =>
  `Style: ${id},Segoe UI,31,${colour},&H00000000,&H00000000,-1,1,3.2,0,2,40,40,14,1`;
writeFileSync(
  file(".ass"),
  [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1280",
    "PlayResY: 800",
    "[V4+ Styles]",
    "Format: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding",
    style("narrator", "&H0057E3FF"),
    style("avatar", "&H00FFE08A"),
    "[Events]",
    "Format: Layer,Start,End,Style,Text",
    ...cues.map(
      (cue) => `Dialogue: 0,${time(cue.start)},${time(cue.end)},${cue.speaker},${cue.text}`,
    ),
    "",
  ].join("\n"),
);

// 2. Sound: every voice at its time, and the music under them.
const clips = narration
  ? cues.map((cue) => ({
      start: Math.round(cue.start),
      path: cue.speaker === "avatar" ? file(".avatar.wav") : resolve(narration, `${cue.key}.wav`),
      avatar: cue.speaker === "avatar",
    }))
  : [];
const inputs = ["-i", input, ...clips.flatMap((clip) => ["-i", clip.path])];
const filters = [`[0:v]subtitles=${name}.ass[video]`];
const seconds = (end / 1000).toFixed(2);
if (clips.length) {
  const narrator = gain(
    clips.filter((clip) => !clip.avatar).map((clip) => clip.path),
    VOICE,
  );
  clips.forEach((clip, i) => {
    const volume = clip.avatar ? gain([clip.path], VOICE) : narrator;
    filters.push(
      `[${i + 1}:a]aresample=48000,aformat=channel_layouts=mono,volume=${volume}dB,adelay=${clip.start}[v${i}]`,
    );
  });
  filters.push(
    `${clips.map((_, i) => `[v${i}]`).join("")}amix=inputs=${clips.length}:normalize=0,apad,atrim=0:${seconds}[voices]`,
  );
}
if (music) {
  inputs.push("-i", music);
  const fade = `afade=t=in:d=1.2,afade=t=out:st=${(end / 1000 - 3).toFixed(2)}:d=3`;
  filters.push(
    `[${clips.length + 1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${gain([music], MUSIC)}dB,atrim=0:${seconds},${fade}[music]`,
  );
}
const limiter = "alimiter=limit=0.89:level=false";
if (clips.length && music) {
  filters.push(
    "[voices]asplit[speech][key]",
    "[music][key]sidechaincompress=threshold=0.015:ratio=2:attack=120:release=900[ducked]",
    `[speech]aformat=channel_layouts=stereo[wide]`,
    `[wide][ducked]amix=inputs=2:normalize=0,${limiter}[sound]`,
  );
} else if (clips.length) {
  filters.push(`[voices]aformat=channel_layouts=stereo,${limiter}[sound]`);
} else if (music) {
  filters.push(`[music]${limiter}[sound]`);
}
const sound = clips.length || music ? ["-map", "[sound]", "-c:a", "aac", "-b:a", "192k"] : ["-an"];

fit(file(".mp4"), 20 * MB, [21, 25, 30], (crf) => [
  ...inputs,
  "-filter_complex",
  filters.join(";"),
  "-map",
  "[video]",
  ...sound,
  ...["-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-pix_fmt", "yuv420p"],
  ...["-t", seconds, "-movflags", "+faststart", file(".mp4")],
]);

// 3. GIF excerpt, taken from the subtitled MP4.
const excerpt = ["-ss", String(gif.start / 1000), "-t", String((gif.end - gif.start) / 1000)];
const sizes = [
  { width: 960, fps: 8 },
  { width: 800, fps: 8 },
  { width: 800, fps: 5 },
  { width: 720, fps: 4 },
];
fit(file(".gif"), 3 * MB, sizes, ({ width, fps }) => [
  ...excerpt,
  "-i",
  file(".mp4"),
  "-vf",
  `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
  file(".gif"),
]);
