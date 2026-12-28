import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guardTranslatedNodes } from './translation-guard.ts';

/** Just enough of the DOM: what the browser throws for, throws here too. */
class FakeNode {
    parentNode: FakeNode | null = null;
    childNodes: FakeNode[] = [];
    readonly nodeName: string;
    constructor(nodeName: string) {
        this.nodeName = nodeName;
    }
    get nodeType() {
        return this.nodeName === '#text' ? 3 : 1;
    }
    insertBefore(node: FakeNode, before: FakeNode | null) {
        const at = before
            ? this.childNodes.indexOf(before)
            : this.childNodes.length;
        if (at < 0) throw new Error('NotFoundError: insertBefore');
        this.childNodes.splice(at, 0, node);
        node.parentNode = this;
        return node;
    }
    removeChild(child: FakeNode) {
        const at = this.childNodes.indexOf(child);
        if (at < 0) throw new Error('NotFoundError: removeChild');
        this.childNodes.splice(at, 1);
        child.parentNode = null;
        return child;
    }
}

const original = { ...methods() };
function methods() {
    const { insertBefore, removeChild } = FakeNode.prototype;
    return { insertBefore, removeChild };
}

/** A button "Continue →" whose text the browser translated. */
function translated(guard: boolean) {
    Object.assign(FakeNode.prototype, original);
    const button = new FakeNode('BUTTON');
    const text = new FakeNode('#text');
    const arrow = new FakeNode('svg');
    button.insertBefore(text, null);
    button.insertBefore(arrow, null);
    const font = new FakeNode('FONT');
    button.insertBefore(font, text);
    button.removeChild(text);
    if (guard) guardTranslatedNodes(FakeNode.prototype as unknown as Node);
    return { button, text, arrow, font };
}

test('without the guard both calls throw', () => {
    const { button, text } = translated(false);
    assert.throws(() => button.insertBefore(new FakeNode('svg'), text));
    assert.throws(() => button.removeChild(text));
});

test('something new goes before the translation of its text', () => {
    const { button, text, font, arrow } = translated(true);
    const spinner = new FakeNode('svg');
    button.insertBefore(spinner, text);
    assert.deepEqual(button.childNodes, [spinner, font, arrow]);
});

test('a removed text takes its translation along', () => {
    const { button, text, arrow } = translated(true);
    button.removeChild(text);
    assert.deepEqual(button.childNodes, [arrow]);
});

test('with several translations nothing of another text is removed', () => {
    const { button, text, font, arrow } = translated(true);
    const other = button.insertBefore(new FakeNode('FONT'), null);
    button.removeChild(text);
    const spinner = button.insertBefore(new FakeNode('svg'), text);
    assert.deepEqual(button.childNodes, [font, arrow, other, spinner]);
});

test('ordinary calls work, and other wrong ones still throw', () => {
    const { button, arrow } = translated(true);
    button.removeChild(arrow);
    assert.throws(() => button.removeChild(arrow));
    assert.throws(() => button.insertBefore(new FakeNode('svg'), arrow));
    const elsewhere = new FakeNode('DIV');
    const text = elsewhere.insertBefore(new FakeNode('#text'), null);
    assert.throws(() => button.removeChild(text));
});
