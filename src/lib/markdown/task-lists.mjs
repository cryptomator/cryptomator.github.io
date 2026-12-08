import { visit } from 'unist-util-visit';

const TASK_LIST_CLASSES = ['contains-task-list', 'task-list-item'];

/** Drops the classes GFM puts on task lists, which Hugo's renderer does not emit. */
export default function rehypeTaskLists() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      const classes = node.properties.className;
      if (Array.isArray(classes) && classes.some((name) => TASK_LIST_CLASSES.includes(name))) {
        const remaining = classes.filter((name) => !TASK_LIST_CLASSES.includes(name));
        node.properties.className = remaining.length ? remaining : undefined;
      }
    });
  };
}
