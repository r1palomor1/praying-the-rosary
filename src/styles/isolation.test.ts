/**
 * All the styles of the app stay on the page once a screen was opened. These checks keep the files
 * apart, so that no screen changes the look of another one.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import postcss, { type AtRule, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

const SRC = resolve(process.cwd(), 'src');
const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
    });

// Only what the app really loads: some old files are left until Phase 7.3
const styles = [
    ...new Set(
        walk(SRC)
            .filter((path) => /\.(tsx?|css)$/.test(path) && !/\.test\./.test(path))
            .flatMap((path) =>
                [...readFileSync(path, 'utf8').matchAll(/^\s*(?:import|@import)\s+['"](\.[^'"]+\.css)['"]/gm)].map(
                    ([, file]) => resolve(dirname(path), file)
                )
            )
    ),
].map((path) => ({ name: basename(path), root: postcss.parse(readFileSync(path, 'utf8'), { from: path }) }));

const isInKeyframes = (rule: Rule) =>
    rule.parent?.type === 'atrule' && (rule.parent as AtRule).name.endsWith('keyframes');

// The general looks: the body, the headings and a few helpers
const GENERAL = ['index.css', 'tokens.css', 'fonts.css'];

describe('the styles of the screens', () => {
    // The build turns "a ? import(b) : import(c)" into one import, and then loads the styles of only one screen
    it('are loaded in the build too: no import() depends on a choice', () => {
        const choices = walk(SRC)
            .filter((path) => /\.tsx?$/.test(path) && !/\.test\./.test(path))
            .filter((path) => /[?:]\s*(\(\)\s*=>\s*)?import\(/.test(readFileSync(path, 'utf8')));
        expect(choices.map((path) => basename(path))).toEqual([]);
    });

    it('are found', () => {
        expect(styles.length).toBeGreaterThan(40);
        expect(styles.map(({ name }) => name)).toContain('MysteryScreen.css');
    });

    it('start with a class that no other file starts with', () => {
        const owners = new Map<string, Set<string>>();
        const without: string[] = [];
        for (const { name, root } of styles) {
            if (GENERAL.includes(name)) continue;
            root.walkRules((rule) => {
                if (isInKeyframes(rule)) return;
                for (const selector of rule.selectors) {
                    // A setting of the whole page may stand before it, such as the size of the text
                    const first = selector.replace(/^(\[data-[^\]]+\]|:root(\[[^\]]+\])?|html(\[[^\]]+\])?)\s+/, '');
                    const className = /^[a-z]*\.([\w-]+)/.exec(first)?.[1];
                    if (className) owners.set(className, (owners.get(className) ?? new Set()).add(name));
                    else without.push(`${name}: ${selector}`);
                }
            });
        }
        expect(without).toEqual([]);
        expect(
            [...owners].filter(([, files]) => files.size > 1).map(([className, files]) => `${className}: ${[...files]}`)
        ).toEqual([]);
    });

    it('give each movement a name of its own, and use only movements that exist', () => {
        const defined: string[] = [];
        const used = new Set<string>();
        for (const { root } of styles) {
            root.walkAtRules(/keyframes$/, (rule) => void defined.push(rule.params));
            root.walkDecls(/^animation(-name)?$/, (declaration) => {
                for (const part of declaration.value.split(',')) {
                    const name = part.split(/\s+/).find((word) => /^[a-z]+(-[a-z]+)+$/i.test(word) && !/^ease|^step|^cubic/.test(word));
                    if (name) used.add(name);
                }
            });
        }
        expect(defined.filter((name, i) => defined.indexOf(name) !== i)).toEqual([]);
        expect([...used].filter((name) => !defined.includes(name))).toEqual([]);
    });

    it('use !important almost nowhere, and say why', () => {
        const found: string[] = [];
        for (const { name, root } of styles) {
            root.walkDecls((declaration) => {
                if (!declaration.important) return;
                const rule = declaration.parent!;
                const isExplained = declaration.prev()?.type === 'comment' || rule.prev()?.type === 'comment';
                found.push(`${name}: ${declaration.prop}${isExplained ? '' : ' WITHOUT A COMMENT'}`);
            });
        }
        for (const path of walk(join(SRC, 'components')).filter((path) => path.endsWith('.tsx') && !/\.test\./.test(path))) {
            if (readFileSync(path, 'utf8').includes('!important')) found.push(`${basename(path)}: WITHOUT A COMMENT`);
        }
        expect(found.filter((text) => text.endsWith('COMMENT'))).toEqual([]);
        expect(found.length).toBeLessThan(5);
    });
});
