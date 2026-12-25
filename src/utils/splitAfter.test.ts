import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { listSourceFiles } from '../test/storageKeyScan';
import { splitAfter } from './splitAfter';

it('splits after what stays with the part before', () => {
    const sentences = /([.!?]["”»]?)\s+(?=["“«¡¿]?\p{Lu})/gu;
    expect(splitAfter('He said: “Rise.” Then  he went. ¡Amén! and more', sentences)).toEqual(['He said: “Rise.”', 'Then  he went.', '¡Amén! and more']);
    expect(splitAfter('one two  three', /()\s+/g)).toEqual(['one', 'two', 'three']);
    expect(splitAfter('Amen.', sentences)).toEqual(['Amen.']);
});

it('the app has no regular expression that older iPhones cannot read: there it would stay blank', () => {
    const withLookbehind = listSourceFiles().filter((file) => !file.includes('.test.') && /\(\?<[=!]/.test(readFileSync(file, 'utf8')));
    expect(withLookbehind).toEqual([]);
});
