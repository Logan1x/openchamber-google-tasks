const CSS = `
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:var(--oc-bg,#fff);color:var(--oc-fg,#1f2328);font-family:var(--oc-font,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:13px;line-height:1.45}
#root{min-height:100%}
[hidden]{display:none!important}
.gt-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.gt-panel{display:flex;flex-direction:column;gap:10px;min-height:100%;padding:12px 12px 16px}
.gt-header{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px}
.gt-title{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em;line-height:1.2}
.gt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--oc-border,currentColor);border-radius:var(--oc-radius,8px);background:var(--oc-elevated,transparent);color:var(--oc-elevated-fg,var(--oc-fg,inherit));font:inherit;font-size:12.5px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer}
.gt-btn:hover:not(:disabled){background:var(--oc-hover,transparent)}
.gt-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
.gt-btn:disabled{opacity:.5;cursor:default}
.gt-btn-primary{border-color:var(--oc-primary,currentColor);background:var(--oc-primary,currentColor);color:var(--oc-primary-fg,#fff)}
.gt-btn-primary:hover:not(:disabled){background:var(--oc-primary,currentColor);filter:brightness(.94)}
.gt-btn-ghost{height:26px;padding:0 8px;border-color:transparent;background:transparent;color:var(--oc-muted,inherit);font-size:12px}
.gt-btn-ghost:hover:not(:disabled){background:var(--oc-hover,transparent);color:var(--oc-fg,inherit)}
.gt-btn-sm{height:28px;padding:0 10px;font-size:12px}
.gt-banner{padding:8px 10px;border:1px solid var(--oc-error,currentColor);border-radius:var(--oc-radius,8px);background:color-mix(in srgb,var(--oc-error,#c62828) 9%,transparent);color:var(--oc-error-text,var(--oc-fg,inherit));font-size:12px;overflow-wrap:anywhere}
.gt-connect{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:28px 6px 12px}
.gt-connect-icon{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:var(--oc-muted-surface,var(--oc-hover,transparent));color:var(--oc-muted,inherit);margin-bottom:2px}
.gt-connect h2{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em}
.gt-copy{margin:0;font-size:12.5px;color:var(--oc-muted,inherit);max-width:260px}
.gt-hint{margin:0;font-size:12px;color:var(--oc-muted,inherit);max-width:270px}
.gt-hint strong{font-weight:600;color:var(--oc-fg,inherit)}
.gt-auth-hint{margin:4px 0 0;font-size:12px;color:var(--oc-info-text,var(--oc-muted,inherit));max-width:270px}
.gt-connect .gt-btn{margin-top:6px}
.gt-main{display:flex;flex-direction:column;gap:8px;min-height:0}
.gt-toolbar{display:flex;align-items:center;gap:8px}
.gt-select{width:100%;min-width:0;height:32px;padding:0 8px;border:1px solid var(--oc-border,currentColor);border-radius:var(--oc-radius,8px);background:var(--oc-elevated,transparent);color:var(--oc-elevated-fg,var(--oc-fg,inherit));font:inherit;font-size:13px;cursor:pointer}
.gt-select:disabled{opacity:.55;cursor:default}
.gt-select:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
.gt-add-form{display:flex;align-items:center;gap:6px}
.gt-add-input{flex:1;min-width:0;height:32px;padding:0 10px;border:1px solid var(--oc-border,currentColor);border-radius:var(--oc-radius,8px);background:var(--oc-elevated,transparent);color:var(--oc-elevated-fg,var(--oc-fg,inherit));font:inherit;font-size:13px}
.gt-add-input::placeholder{color:var(--oc-muted,inherit);opacity:.8}
.gt-add-input:focus{outline:none;border-color:var(--oc-focus,var(--oc-primary,currentColor));box-shadow:0 0 0 2px color-mix(in srgb,var(--oc-focus,var(--oc-primary,#888)) 28%,transparent)}
.gt-add-input:disabled{opacity:.55}
.gt-add-form .gt-btn{height:32px;padding:0 12px}
.gt-tasks{display:flex;flex-direction:column;gap:8px;padding-top:2px}
.gt-group{display:flex;flex-direction:column;gap:1px}
.gt-group-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 6px 4px}
.gt-group-title{font-size:10.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--oc-muted,inherit)}
.gt-group-count{font:10.5px var(--oc-mono,ui-monospace,monospace);color:var(--oc-muted,inherit);font-variant-numeric:tabular-nums}
.gt-task{display:flex;align-items:flex-start;gap:8px;padding:6px;border-radius:calc(var(--oc-radius,8px) - 2px);min-width:0}
.gt-task:hover{background:var(--oc-hover,transparent)}
.gt-task-children{display:flex;flex-direction:column;gap:1px;margin-left:14px;padding-left:12px;border-left:1px solid var(--oc-border,currentColor)}
.gt-task-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px}
.gt-task-line{display:flex;align-items:flex-start;gap:6px;min-width:0}
.gt-checkbox{flex:0 0 auto;width:15px;height:15px;margin:2px 0 0;accent-color:var(--oc-primary,#2f6fed);cursor:pointer}
.gt-checkbox:disabled{cursor:default;opacity:.55}
.gt-checkbox:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor));border-radius:3px}
.gt-task-title{flex:1 1 auto;min-width:0;font-size:13px;line-height:1.4;overflow-wrap:anywhere;padding-top:1px}
.gt-subtask-mark{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:14px;height:18px;margin-top:1px;color:var(--oc-muted,inherit)}
.gt-subtask-mark svg{display:block}
.gt-task-done .gt-task-title{color:var(--oc-muted,inherit);text-decoration:line-through}
.gt-due{flex:0 0 auto;font-size:11px;line-height:1.4;color:var(--oc-muted,inherit);white-space:nowrap;padding-top:2px;font-variant-numeric:tabular-nums}
.gt-notes-toggle{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:calc(var(--oc-radius,8px) - 4px);background:transparent;color:var(--oc-muted,inherit);cursor:pointer}
.gt-notes-toggle:hover{background:var(--oc-hover,transparent);color:var(--oc-fg,inherit)}
.gt-notes-toggle:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
.gt-notes-toggle svg{display:block}
.gt-task-notes{padding:6px 8px;border-radius:calc(var(--oc-radius,8px) - 4px);background:var(--oc-muted-surface,var(--oc-hover,transparent));color:var(--oc-muted,inherit);font-size:12px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
.gt-due-overdue{color:var(--oc-error-text,var(--oc-error,inherit));font-weight:500}
.gt-due-today{color:var(--oc-primary-text,var(--oc-primary,inherit));font-weight:600}
.gt-task-done .gt-due{color:var(--oc-muted,inherit);font-weight:400}
.gt-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:26px 8px;color:var(--oc-muted,inherit);font-size:12.5px}
.gt-spinner{width:14px;height:14px;border:2px solid color-mix(in srgb,var(--oc-muted,#888) 30%,transparent);border-top-color:var(--oc-muted,currentColor);border-radius:50%;animation:gt-spin .8s linear infinite}
@keyframes gt-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.gt-spinner{animation:none}}
.gt-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:28px 12px 18px;color:var(--oc-muted,inherit)}
.gt-empty svg{opacity:.65;margin-bottom:2px}
.gt-empty-title{font-size:13px;font-weight:550;color:var(--oc-fg,inherit)}
.gt-empty-copy{font-size:12px}
.gt-footer{border-top:1px solid transparent}
.gt-footer:not([hidden]){border-top-color:var(--oc-border,currentColor);padding-top:4px}
.gt-completed-toggle{width:100%;border:0;border-radius:calc(var(--oc-radius,8px) - 2px);background:transparent;color:var(--oc-muted,inherit);font:inherit;font-size:12px;padding:6px 8px;cursor:pointer;text-align:center}
.gt-completed-toggle:hover{background:var(--oc-hover,transparent);color:var(--oc-fg,inherit)}
.gt-completed-toggle:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
`;

export const injectStyles = (): void => {
  if (document.getElementById('gt-style')) return;
  const style = document.createElement('style');
  style.id = 'gt-style';
  style.textContent = CSS;
  document.head.append(style);
};
