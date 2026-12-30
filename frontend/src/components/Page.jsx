import Topbar from './Topbar';

/** Standard page frame: top bar + padded body, with an optional toolbar row of actions. */
export default function Page({ title, eyebrow, actions, children }) {
  return (
    <>
      <Topbar title={title} eyebrow={eyebrow} />
      <div className="page-body">
        {actions && <div className="page-toolbar"><div className="spacer" />{actions}</div>}
        {children}
      </div>
    </>
  );
}
