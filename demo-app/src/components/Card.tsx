"use client";

import React from "react";

interface CardProps {
    children: React.ReactNode;
    title?: string;
    className?: string;
    testId?: string;
}

export function Card({ children, title, className = "", testId }: CardProps) {
    return (
        <div
            data-testid={testId}
            className={`bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200 dark:border-gray-700 p-6 ${className}`}
        >
            {title && (
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                    {title}
                </h3>
            )}
            {children}
        </div>
    );
}
