/** @vitest-environment node */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { VoiceList } from './voiceList';

const FOLDER = 'public/voices/v1';
const list = JSON.parse(readFileSync(`${FOLDER}/list.json`, 'utf8')) as VoiceList;
const files = [...Object.values(list.shared).flat(), ...Object.values(list.voices).flatMap((voice) => voice.files)];

it('every file of the voices is there, complete and unchanged', () => {
    const wrong = files.filter(({ file, bytes, sha256 }) => {
        const data = readFileSync(`${FOLDER}/${file}`);
        return data.length !== bytes || createHash('sha256').update(data).digest('hex') !== sha256;
    });
    expect(wrong).toEqual([]);
});

it('there is nothing else in the folder', () => {
    const known = [...files.map(({ file }) => file), 'list.json', 'licences.txt'].sort();
    const there = readdirSync(FOLDER, { recursive: true, encoding: 'utf8' }).filter((file) => statSync(`${FOLDER}/${file}`).isFile()).map((file) => file.replaceAll('\\', '/')).sort();
    expect(there).toEqual(known);
});
