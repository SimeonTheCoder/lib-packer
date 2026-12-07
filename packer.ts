import { readFile } from 'node:fs/promises';

const STR_CHARS = '/\'"';
const SYMBOL_CHARS = ';,{}';

function processLinePart(linePart: string) {
	let newLinePart = '';

	for (let i = 0; i < linePart.length; i++) {
		const currChar: string = linePart[i]!;

		newLinePart += currChar;

		if (
			SYMBOL_CHARS.includes(currChar) &&
			i != linePart.length - 1 &&
			linePart[i + 1] != ' '
		) {
			newLinePart += ' ';
		}
	}

	return newLinePart;
}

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
			toAdd.push(processLinePart(newStr));
			newStr = '';
		}
	}

	if (newStr.trim().length != 0) toAdd.push(processLinePart(newStr));

	return toAdd;
}

const wordRegex = /([A-Za-z-0-9]+)/g;
const pathRegex =
	/('|")(?:[.]\/)?[A-Za-z-0-9]+(\/[A-Za-z-0-9]+)?(?:[.](?:ts|js))?\1/g;

function extract(line: string, pattern: string): string[] | null {
	if (line.includes(pattern)) return [pattern];

	if (pattern.includes('WORD')) {
		const params = pattern.split(' ');

		const executionResult = line.match(wordRegex);

		if (executionResult == null) return null;

		const atLeast = params[1]!.includes('+');
		const limit: number = parseInt(
			params[1]?.slice(0, params[1].length - (atLeast ? 1 : 0))!,
		);

		const toReturn = executionResult.toString().split(',');

		if (params.length == 1)
			return executionResult.length == limit ? toReturn : null;
		else return executionResult.length >= limit ? toReturn : null;
	} else if (pattern.includes('PATH')) {
		const executionResult = line.match(pathRegex);

		if (executionResult == null) return null;
		return [executionResult.toString()];
	}

	return null;
}

type Import = {
	objects: string[];
	path: string;
};

function stripImports(lines: Readonly<string[]>): [string[], Import[]] {
	const criterionMap = {
		import: '',
		'{': '',
		'WORD 1+': 'objects',
		'}': '',
		from: '',
		PATH: 'path',
	};

	const newLines: string[] = [];

	const imports: any[] = [];

	for (let i = 0; i < lines.length; i++) {
		let currLine: string = lines[i]!;

		if (!currLine.includes('import')) {
			newLines.push(currLine);
			continue;
		}

		let extensions = 0;
		let lineCopy = currLine;

		const currObj: any = {};

		for (let criteria in criterionMap) {
			let result: string[] | null;

			while (true) {
				result = extract(lineCopy, criteria);

				if (result) {
					const propertyName = criteria as keyof typeof criterionMap;
					const propertyName2 = criterionMap[
						propertyName
					] as keyof typeof currObj;

					if (criterionMap[propertyName] != '')
						currObj[propertyName2] = result;

					for (let resultToken of result) {
						let start = lineCopy.indexOf(resultToken);
						lineCopy =
							lineCopy.slice(0, start) +
							lineCopy.slice(start + resultToken.length);
						lineCopy.trim();
					}

					break;
				}

				if (i == lines.length - 1 - extensions)
					throw new Error('Invalid import statement!');

				extensions++;

				currLine = currLine.trim();
				lineCopy = lineCopy.trim();

				currLine += ' ' + lines[i + extensions]?.trim();
				lineCopy += ' ' + lines[i + extensions]?.trim();
			}
		}

		// newLines.push(currLine);
		i += extensions;

		imports.push(currObj);
	}

	return [newLines, imports];
}

function getLinesAndImports(fileString: string): [string[], Import[]] {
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

	return stripImports(lines);
}

const file = await readFile('./src/index.js', { encoding: 'utf-8' });
const [lines, imports] = getLinesAndImports(file);

for (let line of lines) {
	console.log(line);
}

for (let imp of imports) {
	console.log(imp);
}
