"use client";
import type { Category } from "@/data/sprites";

const categories: Category[] = [
  "All",
  "Animals",
  "Fantasy",
  "Robots",
  "Vehicles",
  "Gaming",
  "Space",
  "Food",
];

export default function CategoryFilter({
  value,
  onChange,
}: {
  value: Category;
  onChange: (category: Category) => void;
}) {
  return (
    <div className="category-filter">
      <div className="sidebar-heading">FILTER BY CATEGORY</div>
      <div className="category-list">
        {categories.map(category => (
          <button
            type="button"
            key={category}
            aria-pressed={value === category}
            className={value === category ? "active" : ""}
            onClick={() => onChange(category)}
          >
            {category}
          </button>
        ))}
      </div>
    </div>
  );
}
