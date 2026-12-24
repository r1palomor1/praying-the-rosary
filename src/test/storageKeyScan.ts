/**
 * Finds every `localStorage` key used in the app's source code.
 *
 * Most keys are not written as plain text at the call. They come from constants
 * (`STORAGE_KEY`), constant objects (`STORAGE_KEYS.SESSION`) or templates
 * (`dailyReadings_completed_${date}`), so this uses the TypeScript compiler to
 * work out the real key instead of searching the text.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export interface KeyUse {
    /** Path from the project root, with forward slashes. */
    file: string;
    line: number;
    /** The key as written in the code. */
    expression: string;
    /** Keys this expression can stand for, or `null` when only running the app can tell. */
    candidates: string[] | null;
    /** False when part of the key is only known while the app runs, so `candidates` are samples. */
    exact: boolean;
}

interface Resolved {
    values: string[];
    exact: boolean;
}

/** Functions whose first argument is a storage key. */
const STORAGE_METHODS = new Set(['getItem', 'setItem', 'removeItem']);
const HELPER_FUNCTIONS = new Set(['readJson', 'writeJson', 'writeText']);

/** Stand-ins for the parts of a template that are only known while the app runs. */
const SAMPLE_PARTS = ['2026-01-01', 'joyful', '1'];

export function listSourceFiles(root = 'src'): string[] {
    return readdirSync(root, { recursive: true, encoding: 'utf8' })
        .map((file) => path.posix.join(root, file.replaceAll('\\', '/')))
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.startsWith('src/test/'))
        .sort();
}

/** `extraFiles` lets a test add a pretend source file without writing it to disk. */
export function scanStorageKeys(files: string[], extraFiles: Record<string, string> = {}): KeyUse[] {
    const options: ts.CompilerOptions = {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        jsx: ts.JsxEmit.ReactJSX,
        allowImportingTsExtensions: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
    };
    const host = ts.createCompilerHost(options);
    const { fileExists, readFile, getSourceFile } = host;
    const extra = (name: string) => extraFiles[path.relative(process.cwd(), path.resolve(name)).replaceAll('\\', '/')];
    host.fileExists = (name) => extra(name) !== undefined || fileExists.call(host, name);
    host.readFile = (name) => extra(name) ?? readFile.call(host, name);
    host.getSourceFile = (name, ...rest) => {
        const text = extra(name);
        return text === undefined
            ? getSourceFile.call(host, name, ...rest)
            : ts.createSourceFile(name, text, ts.ScriptTarget.ES2022, true);
    };

    const wanted = [...files, ...Object.keys(extraFiles)];
    const program = ts.createProgram(wanted, options, host);
    const checker = program.getTypeChecker();

    const literalTypes = (node: ts.Expression): string[] | null => {
        const type = checker.getTypeAtLocation(node);
        const parts = type.isUnion() ? type.types : [type];
        return parts.every((part) => part.isStringLiteral()) ? parts.map((part) => (part as ts.StringLiteralType).value) : null;
    };

    const resolve = (node: ts.Expression, depth = 0): Resolved | null => {
        if (depth > 5) return null;
        if (ts.isStringLiteralLike(node)) return { values: [node.text], exact: true };

        const literals = literalTypes(node);
        if (literals) return { values: literals, exact: true };

        if (ts.isTemplateExpression(node)) {
            let values = [node.head.text];
            let exact = true;
            for (const span of node.templateSpans) {
                const part = resolve(span.expression, depth + 1);
                if (!part?.exact) exact = false;
                const choices = part?.exact ? part.values : SAMPLE_PARTS;
                values = values.flatMap((start) => choices.map((choice) => start + choice + span.literal.text));
            }
            return { values, exact };
        }

        if (ts.isIdentifier(node)) {
            const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
            if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer) {
                return resolve(declaration.initializer, depth + 1);
            }
        }
        return null;
    };

    const isStorageCall = (call: ts.CallExpression): boolean => {
        const callee = call.expression;
        if (ts.isIdentifier(callee)) return HELPER_FUNCTIONS.has(callee.text);
        if (!ts.isPropertyAccessExpression(callee) || !STORAGE_METHODS.has(callee.name.text)) return false;
        return /(^|\.)localStorage$/.test(callee.expression.getText());
    };

    const uses: KeyUse[] = [];
    for (const file of wanted) {
        const source = program.getSourceFile(file);
        if (!source) throw new Error(`Could not read ${file}`);
        const visit = (node: ts.Node) => {
            if (ts.isCallExpression(node) && node.arguments.length > 0 && isStorageCall(node)) {
                const argument = node.arguments[0];
                const resolved = resolve(argument);
                uses.push({
                    file,
                    line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
                    expression: argument.getText(),
                    candidates: resolved?.values ?? null,
                    exact: resolved?.exact ?? false,
                });
            }
            ts.forEachChild(node, visit);
        };
        visit(source);
    }
    return uses;
}
