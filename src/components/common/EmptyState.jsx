import React from 'react';
import './EmptyState.css';

export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state-box">
      {Icon && (
        <div className="empty-state-icon-circle">
          <Icon style={{ width: 22, height: 22 }} strokeWidth={1.5} />
        </div>
      )}
      <h3 className="empty-state-title">{title}</h3>
      {description && (
        <p className="empty-state-description">{description}</p>
      )}
      {action && <div>{action}</div>}
    </div>
  );
}
