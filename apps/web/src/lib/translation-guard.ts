/**
 * Page translation (Chrome's, Edge's) takes text nodes out of the page and
 * puts <font> elements in their place. React still holds the old text nodes:
 * as soon as it removes one, or inserts something before one, the browser
 * throws ("The node to be removed is not a child of this node") and the
 * error page replaces what the person was doing.
 *
 * The panel is not closed to translation (translate="no"): people read it,
 * and what customers write, in more languages than its own six. Instead the
 * two calls find the translation that stands where the text was. Only text
 * nodes that are no longer in the page are handled; every other wrong call
 * still throws, so real bugs stay visible.
 */

/** The translation of a text that was taken out of parent, if it is clear. */
function translationOf(parent: Node): ChildNode | null {
    const fonts = [...parent.childNodes].filter((n) => n.nodeName === 'FONT');
    return fonts.length === 1 ? fonts[0]! : null;
}

function takenOut(node: Node | null, from: Node): node is Text {
    return (
        node !== null &&
        node.nodeType === 3 && // a text
        node.parentNode === null &&
        from.nodeType === 1 // in an element
    );
}

type NodeMethods = Pick<Node, 'insertBefore' | 'removeChild'>;

/** Wraps the two methods of proto (Node.prototype). */
export function guardTranslatedNodes(proto: NodeMethods) {
    const { insertBefore, removeChild } = proto;

    proto.insertBefore = function <T extends Node>(
        this: Node,
        node: T,
        before: Node | null,
    ): T {
        // Several translations: at the end is better than an error page.
        const at = takenOut(before, this) ? translationOf(this) : before;
        return insertBefore.call(this, node, at) as T;
    };

    proto.removeChild = function <T extends Node>(this: Node, child: T): T {
        if (!takenOut(child, this)) return removeChild.call(this, child) as T;
        const translated = translationOf(this);
        if (translated) removeChild.call(this, translated);
        return child;
    };
}
