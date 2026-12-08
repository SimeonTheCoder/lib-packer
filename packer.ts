import { readFile } from 'node:fs/promises';
import { Path } from './path.js';

const STR_CHARS = '/\'"';
// const SYMBOL_CHARS = ';,{}';

// function processLinePart(linePart: string) {
// 	let newLinePart = '';

// 	for (let i = 0; i < linePart.length; i++) {
// 		const currChar: string = linePart[i]!;

// 		newLinePart += currChar;

// 		if (
// 			SYMBOL_CHARS.includes(currChar) &&
// 			i != linePart.length - 1 &&
// 			linePart[i + 1] != ' '
// 		) {
// 			newLinePart += ' ';
// 		}
// 	}

// 	return newLinePart;
// }

function splitLine(line: string) {
	const stack: string[] = [];

	const toAdd = [];
	let newStr = '';

	for (let ch of line) {
		newStr += ch;

		if (STR_CHARS.includes(ch)) {
			for (let quotChar of STR_CHARS) {
				if (ch != quotChar) continue;

				if (stack[stack.length - 1] == quotChar)
					stack.splice(stack.length - 1, 1);
				else stack.push(quotChar);
			}
		}

		if (ch == ';' && stack.length == 0) {
			toAdd.push(newStr);
			newStr = '';
		}
	}

	if (newStr.trim().length != 0) toAdd.push(newStr);

	return toAdd;
}

const wordRegex = /([A-Za-z-0-9]+)/g;
const pathRegex =
	/('|")(?:[.]\/)?[A-Za-z-0-9]+(\/[A-Za-z-0-9]+)?(?:[.](?:ts|js))?\1/g;
const typeWords = ['function', 'class', 'let', 'const', 'type', 'interface'];

function formatPath(pathString: string) {
	return pathString.replaceAll("'", '').replaceAll('"', '');
}

function extract(line: string, pattern: string): string[] | null {
	if (line.includes(pattern)) return [pattern];

	if (pattern.toLocaleLowerCase().includes('word')) {
		const params = pattern.split(' ');

		const executionResult = line.match(wordRegex);

		if (executionResult == null) return null;

		const atLeast = params[1]!.includes('+');
		const limit: number = parseInt(
			params[1]?.slice(0, params[1].length - (atLeast ? 1 : 0))!,
		);

		const toReturn = executionResult.toString().split(',');

		if (params.length == 1) return executionResult.slice(0, limit);
		else return executionResult.length >= limit ? toReturn : null;
	} else if (pattern.toLocaleLowerCase().includes('path')) {
		const executionResult = line.match(pathRegex);

		if (executionResult == null) return null;
		return [formatPath(executionResult.toString())];
	} else if (pattern.toLocaleLowerCase().includes('type')) {
		for (let typeWord of typeWords)
			if (line.includes(typeWord)) return [typeWord];

		return null;
	}

	return null;
}

type Declaration = {
	objects: string[];
	path: string;
};

function extractImportStatement(
	currLine: string,
	i: number,
	lines: Readonly<string[]>,
	imports: Declaration[],
): [string, number] {
	const importCriterionMap = {
		import: '',
		from: '',
		'{': '',
		'}': '',
		path: 'path',
		'WORD 1+': 'objects',
	};

	const [success, result] = extractStatement(
		importCriterionMap,
		currLine,
		i,
		lines,
	);

	if (!success) throw new Error('Invalid import statement!');

	const [currObj, newCurrLine, newI] = result;

	imports.push(currObj);
	return [newCurrLine, newI];
}

function extractStatement(
	map: any,
	currLine: string,
	i: number,
	lines: Readonly<string[]>,
	singleLine?: boolean,
): [boolean, [any, string, number]] {
	let extensions = 0;
	let lineCopy = currLine;

	const currObj: any = {};

	for (let criteria in map) {
		let result: string[] | null;

		while (true) {
			result = extract(lineCopy, criteria);

			if (result) {
				const propertyName = criteria as keyof typeof map;
				const propertyName2 = map[propertyName] as keyof typeof currObj;

				if (map[propertyName] != '') currObj[propertyName2] = result;

				for (let resultToken of result) {
					let start = lineCopy.indexOf(resultToken);
					lineCopy =
						lineCopy.slice(0, start) +
						lineCopy.slice(start + resultToken.length);
					lineCopy.trim();
				}

				break;
			}

			if (singleLine || i == lines.length - 1 - extensions)
				return [false, null!];

			extensions++;

			currLine = currLine.trim();
			lineCopy = lineCopy.trim();

			currLine += ' ' + lines[i + extensions]?.trim();
			lineCopy += ' ' + lines[i + extensions]?.trim();
		}
	}

	i += extensions;
	return [true, [currObj, currLine, i]];
}

function extractExportStatement(
	currLine: string,
	i: number,
	lines: Readonly<string[]>,
	exports: Declaration[],
): [string, number] {
	const internalExportCriterionMap = {
		export: '',
		type: 'type',
		'word 1': 'objects',
	};

	const externalExportCriterionMap = {
		export: '',
		from: '',
		'{': '',
		'}': '',
		path: 'path',
		'word 1': 'objects',
	};

	const [success, run1] = extractStatement(
		internalExportCriterionMap,
		currLine,
		i,
		lines,
		true,
	);

	if (success) {
		const result = run1[0];
		result.objects.splice(1, result.objects.length - 1);

		exports.push(run1[0]);
		return [currLine.replace('export ', ''), i];
	}

	const [success2, run2] = extractStatement(
		externalExportCriterionMap,
		currLine,
		i,
		lines,
	);

	if (!success2) throw new Error('Invalid export statement!');

	run2[0].objects.splice(1, run2[0].objects.length - 1);
	exports.push(run2[0]);

	return [currLine, i];
}

function stripDeclarations(
	lines: Readonly<string[]>,
): [string[], Declaration[], Declaration[]] {
	const newLines: string[] = [];

	const imports: any[] = [];
	const exports: any[] = [];

	for (let i = 0; i < lines.length; i++) {
		let currLine: string = lines[i]!;

		if (currLine.includes('import')) {
			const [currLineNew, iNew] = extractImportStatement(
				currLine,
				i,
				lines,
				imports,
			);

			currLine = currLineNew;
			i = iNew;

			continue;
		}

		if (currLine.includes('export')) {
			const [currLineNew, iNew] = extractExportStatement(
				currLine,
				i,
				lines,
				exports,
			);

			currLine = currLineNew;
			i = iNew;

			newLines.push(currLine);
			continue;
		}

		newLines.push(currLine);
	}

	return [newLines, imports, exports];
}

function getLinesAndImports(
	fileString: string,
): [string[], Declaration[], Declaration[]] {
	const lines: string[] = [];

	let curr = '';
	for (let i = 0; i < fileString.length; i++) {
		if (
			fileString[i] != '\r' &&
			fileString[i] != '\n' &&
			i != fileString.length - 1
		) {
			curr += fileString[i];
			continue;
		}

		if (!curr.includes('//')) lines.push(...splitLine(curr));
		curr = '';
	}

	return stripDeclarations(lines);
}

const visited: string[] = [];
const queue: [string, string][] = [];

const PATH = './src';
const ENTRYPOINT = 'index.js';

queue.push([PATH, ENTRYPOINT]);

while (queue.length > 0) {
	const [currDir, currFile] = queue.splice(0, 1)[0]!;
	const filename = Path.append(currDir, currFile);

	visited.push(filename);

	const file = await readFile(filename, {
		encoding: 'utf-8',
	});
	const [lines, imports, exports] = getLinesAndImports(file);

	for (let line of lines) {
		console.log(line);
	}

	for (let exp of exports) {
		console.log(exp);
	}

	for (let imp of imports) {
		console.log(imp);

		const currPath: string = Path.append(currDir, imp.path[0]!);
		if (!visited.includes(currPath))
			queue.push([Path.dirname(currPath), Path.filename(currPath)]);

		console.log(currPath);
		console.log(Path.dirname(currPath));
		console.log(Path.filename(currPath));
	}
}
