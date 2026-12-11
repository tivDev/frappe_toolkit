export interface TreeNode {
    row: Record<string, any>;
    children: TreeNode[];
    indent: number;
    key: any;
    origIdx: number;
}

export function computeHierarchy(rows: Record<string, any>[]): void {
    if (!Array.isArray(rows)) return;

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const indent = Number(row.indent) || 0;
        row.__indent = indent;

        let hasChildren = false;
        if (i + 1 < rows.length) {
            const nextIndent = Number(rows[i + 1].indent) || 0;
            hasChildren = nextIndent > indent;
        }
        row.__hasChildren = hasChildren;
        row.__tr = row.__tr || null;
        row.__toggleEl = row.__toggleEl || null;
    }
}

export function buildForest(
    rows: Record<string, any>[],
    originalIndexMap: Map<Record<string, any>, number> = new Map(),
    extractKey: ((row: Record<string, any>) => any) | null = null
): TreeNode[] {
    if (!Array.isArray(rows)) return [];

    const roots: TreeNode[] = [];
    const stack: { indent: number; node: TreeNode }[] = [];

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const indent = Number(row.indent) || 0;
        const node: TreeNode = {
            row,
            children: [],
            indent,
            key: extractKey ? extractKey(row) : null,
            origIdx: originalIndexMap?.get(row) ?? i,
        };

        while (stack.length && stack[stack.length - 1].indent >= indent) {
            stack.pop();
        }

        if (stack.length) {
            stack[stack.length - 1].node.children.push(node);
        } else {
            roots.push(node);
        }

        stack.push({ indent, node });
    }

    return roots;
}

export function flattenForest(forest: TreeNode[]): Record<string, any>[] {
    const out: Record<string, any>[] = [];
    const walk = (nodes: TreeNode[]) => {
        if (!Array.isArray(nodes)) return;
        for (const n of nodes) {
            out.push(n.row);
            if (n.children && n.children.length) {
                walk(n.children);
            }
        }
    };
    walk(forest);
    return out;
}
