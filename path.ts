export class Path {
	private path: string[];

	constructor(str: string) {
		this.path = str.split('/');
	}

	public toString = (): string => {
		return this.path.join('/');
	};

	public append = (pathBStr: string) => {
		const pathB = new Path(pathBStr);

		for (let part of pathB.path) {
			if (part == '.') continue;
			if (part == '..') {
				this.path.splice(this.path.length - 1, 1);
				continue;
			}

			this.path.push(part);
		}
	};

	public static append = (pathAStr: string, pathBStr: string): string => {
		const pathA = new Path(pathAStr);
		pathA.append(pathBStr);

		return pathA.toString();
	};

	public static filename = (pathStr: string): string => {
		const asPath = new Path(pathStr);
		return asPath.path[asPath.path.length - 1]!;
	};

	public static dirname = (pathStr: string): string => {
		const asPath = new Path(pathStr);
		asPath.path.splice(asPath.path.length - 1, 1);

		return asPath.toString();
	};
}

const pathA = '~/Coding/JS';
const pathB = '../CSharp/test';

console.log(Path.append(pathA, pathB));
