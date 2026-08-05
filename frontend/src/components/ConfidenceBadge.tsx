import React from 'react';

interface Props {
  confidence: number;
}

export const ConfidenceBadge: React.FC<Props> = ({ confidence }) => {
  let tier = 'low';
  let label = 'Low';

  if (confidence >= 0.8) {
    tier = 'high';
    label = 'High';
  } else if (confidence >= 0.4) {
    tier = 'medium';
    label = 'Medium';
  }

  return <span className={`badge badge-${tier}`}>{label} Confidence</span>;
};
