import { Button, notification } from 'antd';

// Holds an action back for a few seconds and offers Undo. Nothing is sent until the time runs out,
// so undoing (or closing the tab) leaves the data untouched.
export function runWithUndo({ title, detail, seconds = 6, run }) {
  const key = `undo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const timer = setTimeout(() => {
    notification.destroy(key);
    run();
  }, seconds * 1000);

  notification.open({
    key,
    title,
    placement: 'bottomRight',
    duration: 0,
    closeIcon: false,
    description: (
      <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span>{detail}</span>
          <Button
            size="small"
            type="primary"
            onClick={() => { clearTimeout(timer); notification.destroy(key); }}
          >
            Undo
          </Button>
        </div>
        <div className="undo-bar" style={{ '--undo-ms': `${seconds}s` }}><i /></div>
      </>
    ),
  });
}
