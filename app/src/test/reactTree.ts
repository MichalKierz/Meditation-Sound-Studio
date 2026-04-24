import assert from "node:assert/strict";
import { Fragment, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";

interface ResolvedTextNode {
  kind: "text";
  text: string;
}

export interface ResolvedElementNode {
  kind: "element";
  type: string;
  props: Record<string, unknown>;
  children: ResolvedNode[];
  textContent: string;
}

type ResolvedNode = ResolvedElementNode | ResolvedTextNode;

export function renderTree(node: ReactNode): ResolvedNode[] {
  return resolveNode(node);
}

export function renderComponent<Props>(
  Component: (props: Props) => ReactNode,
  props: Props,
) {
  return renderTree(Component(props));
}

export function findButtonByText(tree: ResolvedNode[], text: string) {
  const matches = findElements(tree, (node) =>
    node.type === "button" &&
    normalizeText(node.textContent).includes(normalizeText(text))
  );

  assert.equal(
    matches.length,
    1,
    `Expected exactly one button with text "${text}", received ${matches.length}.`,
  );

  return matches[0];
}

export function findAllButtonsByText(tree: ResolvedNode[], text: string) {
  return findElements(tree, (node) =>
    node.type === "button" &&
    normalizeText(node.textContent).includes(normalizeText(text))
  );
}

export function treeIncludesText(tree: ResolvedNode[], text: string) {
  const normalized = normalizeText(text);
  return findElements(tree, (node) =>
    normalizeText(node.textContent).includes(normalized)
  ).length > 0;
}

export function findControlByLabel(tree: ResolvedNode[], labelText: string) {
  const labels = findElements(tree, (node) =>
    node.type === "label" && node.textContent.includes(labelText)
  );

  assert.equal(
    labels.length,
    1,
    `Expected exactly one label containing "${labelText}", received ${labels.length}.`,
  );

  const control = findDescendants(labels[0], (node) =>
    node.type === "input" || node.type === "select" || node.type === "textarea"
  )[0];

  assert.ok(control, `Expected a form control inside label "${labelText}".`);
  return control;
}

export function click(node: ResolvedElementNode) {
  assert.equal(node.type, "button", `Expected a button, received "${node.type}".`);
  assert.notEqual(node.props.disabled, true, `Button "${node.textContent}" is disabled.`);

  const onClick = node.props.onClick;
  assert.equal(typeof onClick, "function", `Button "${node.textContent}" is missing onClick.`);
  (onClick as (event: FakeEvent) => void)(createEvent());
}

export function changeValue(node: ResolvedElementNode, value: string, checked = false) {
  const onChange = node.props.onChange;
  assert.equal(typeof onChange, "function", `Control "${node.type}" is missing onChange.`);

  (onChange as (event: FakeChangeEvent) => void)({
    ...createEvent(),
    target: {
      value,
      checked,
    },
  });
}

function resolveNode(node: ReactNode): ResolvedNode[] {
  if (
    node === null ||
    node === undefined ||
    typeof node === "boolean"
  ) {
    return [];
  }

  if (Array.isArray(node)) {
    return node.flatMap((item) => resolveNode(item));
  }

  if (typeof node === "string" || typeof node === "number") {
    return [
      {
        kind: "text",
        text: String(node),
      },
    ];
  }

  if (!isValidElement(node)) {
    return [];
  }

  const element = node as ReactElement<Record<string, unknown>>;

  if (element.type === Fragment) {
    return resolveNode(element.props.children as ReactNode);
  }

  if (typeof element.type === "function") {
    const component = element.type as (props: Record<string, unknown>) => ReactNode;
    return resolveNode(component(element.props));
  }

  if (typeof element.type !== "string") {
    return [];
  }

  const children = resolveNode(element.props.children as ReactNode);
  return [
    {
      kind: "element",
      type: element.type,
      props: element.props,
      children,
      textContent: flattenText(children),
    },
  ];
}

function flattenText(nodes: ResolvedNode[]): string {
  return nodes
    .map((node) => (node.kind === "text" ? node.text : node.textContent))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function findElements(
  tree: ResolvedNode[],
  predicate: (node: ResolvedElementNode) => boolean,
): ResolvedElementNode[] {
  return tree.flatMap((node) => findInNode(node, predicate));
}

function findInNode(
  node: ResolvedNode,
  predicate: (node: ResolvedElementNode) => boolean,
): ResolvedElementNode[] {
  if (node.kind === "text") {
    return [];
  }

  const matches = predicate(node) ? [node] : [];
  return [...matches, ...node.children.flatMap((child) => findInNode(child, predicate))];
}

function findDescendants(
  node: ResolvedElementNode,
  predicate: (node: ResolvedElementNode) => boolean,
) {
  return node.children.flatMap((child) => findInNode(child, predicate));
}

function createEvent(): FakeEvent {
  return {
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      return undefined;
    },
  };
}

interface FakeEvent {
  defaultPrevented: boolean;
  preventDefault: () => void;
  stopPropagation: () => void;
}

interface FakeChangeEvent extends FakeEvent {
  target: {
    value: string;
    checked: boolean;
  };
}
