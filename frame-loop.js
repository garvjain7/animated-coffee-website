const tasks = new Set();
let frame = 0;
let running = false;

function tick(now) {
  frame = 0;
  if (document.hidden) return;
  running = true;
  let active = false;
  for (const task of tasks) active = task(now) !== false || active;
  running = false;
  if (active && !frame) frame = requestAnimationFrame(tick);
}

export function addFrameTask(task) {
  tasks.add(task);
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  return () => {
    tasks.delete(task);
    if (!tasks.size && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

export function wakeFrameLoop() {
  if (tasks.size && !frame && !running && !document.hidden) frame = requestAnimationFrame(tick);
}

document.addEventListener('visibilitychange', wakeFrameLoop);
