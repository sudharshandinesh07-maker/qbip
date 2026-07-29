import React from 'react';

export function Background() {
  return (
    <>
      <div className="fixed inset-0 quantum-grid pointer-events-none z-0"></div>
      <div className="orb top-[-100px] right-[-100px] z-0 pointer-events-none"></div>
      <div 
        className="orb bottom-[-100px] left-[200px] z-0 pointer-events-none" 
        style={{ background: 'radial-gradient(circle, rgba(59, 130, 246, 0.1) 0%, rgba(34, 211, 238, 0) 70%)' }}
      ></div>
    </>
  );
}
