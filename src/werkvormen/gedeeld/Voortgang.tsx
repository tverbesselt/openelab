"use client";

import React from "react";

export function Voortgang({ label, percentage }: { label: string; percentage: number }) {
  return (
    <>
      <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
        <span>{label}</span>
        <span>{percentage}% klaar</span>
      </div>
      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mb-6">
        <div
          className="h-full bg-merk transition-all duration-300 rounded-full"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </>
  );
}
