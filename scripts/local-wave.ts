export function wave(pcm: Buffer, rate: number) {
  const header = Buffer.alloc(44);
  header.write("RIFF");
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
export function kokoroWave(samples: Float32Array) {
  const pcm = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) =>
    pcm.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, value)) * 32767),
      index * 2,
    ),
  );
  return wave(pcm, 24000);
}
