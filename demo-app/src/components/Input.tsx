"use client";

import React from "react";

interface InputProps {
    label?: string;
    placeholder?: string;
    type?: "text" | "email" | "password" | "number";
    value?: string;
    onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
    error?: string;
    testId?: string;
    className?: string;
}

export function Input({
    label,
    placeholder,
    type = "text",
    value,
    onChange,
    error,
    testId,
    className = "",
}: InputProps) {
    return (
        <div className={`space-y-1 ${className}`}>
            {label && (
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {label}
                </label>
            )}
            <input
                type={type}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                data-testid={testId}
                className={`w-full px-4 py-2 rounded-lg border ${error
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 dark:border-gray-600 focus:ring-blue-500"
                    } bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 transition-all`}
            />
            {error && <p className="text-sm text-red-500">{error}</p>}
        </div>
    );
}
