'use client';

import { useEffect } from 'react';

export default function ExtensionErrorGuard() {
  useEffect(() => {
    const isExtensionError = (reason) => {
      const msg = String(reason?.message || reason || '');
      const stack = String(reason?.stack || '');
      return (
        stack.includes('chrome-extension://') ||
        stack.includes('moz-extension://') ||
        msg.includes('MetaMask') ||
        msg.includes('Failed to connect to MetaMask')
      );
    };

    const handleRejection = (event) => {
      if (isExtensionError(event.reason)) {
        event.preventDefault();
      }
    };

    const handleError = (event) => {
      if (
        String(event.filename || '').includes('chrome-extension://') ||
        String(event.message || '').includes('MetaMask')
      ) {
        event.preventDefault();
      }
    };

    window.addEventListener('unhandledrejection', handleRejection);
    window.addEventListener('error', handleError);
    return () => {
      window.removeEventListener('unhandledrejection', handleRejection);
      window.removeEventListener('error', handleError);
    };
  }, []);

  return null;
}
