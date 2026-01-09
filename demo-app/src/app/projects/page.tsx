"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Project {
    id: number;
    name: string;
    description: string;
    status: "Active" | "Completed" | "On Hold";
    priority: "High" | "Medium" | "Low";
}

export default function ProjectsPage() {
    const router = useRouter();
    const [projects, setProjects] = useState<Project[]>([
        {
            id: 1,
            name: "Website Redesign",
            description: "Overhaul the main corporate website with new branding.",
            status: "Active",
            priority: "High",
        },
        {
            id: 2,
            name: "Mobile App MVP",
            description: "Initial release of the iOS application.",
            status: "On Hold",
            priority: "Medium",
        },
    ]);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newProject, setNewProject] = useState<Partial<Project>>({
        name: "",
        description: "",
        status: "Active",
        priority: "Medium",
    });

    const handleCreateProject = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newProject.name || !newProject.description) return;

        const project: Project = {
            id: Date.now(),
            name: newProject.name,
            description: newProject.description,
            status: newProject.status as any,
            priority: newProject.priority as any,
        };

        setProjects([...projects, project]);
        setIsModalOpen(false);
        setNewProject({ name: "", description: "", status: "Active", priority: "Medium" });
    };

    const handleDelete = (id: number) => {
        setProjects(projects.filter((p) => p.id !== id));
    };

    return (
        <div className="min-h-screen bg-slate-900 text-slate-100 p-8">
            <div className="max-w-6xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <button
                            onClick={() => router.push("/dashboard")}
                            className="text-slate-400 hover:text-white mb-2 flex items-center gap-2"
                            data-testid="back-button"
                        >
                            ← Back to Dashboard
                        </button>
                        <h1 className="text-3xl font-bold text-white" data-testid="projects-title">
                            Project Management
                        </h1>
                    </div>
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
                        data-testid="new-project-btn"
                    >
                        + New Project
                    </button>
                </div>

                {/* Projects Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map((project) => (
                        <div
                            key={project.id}
                            className="bg-slate-800 border border-slate-700 rounded-xl p-6 hover:border-slate-600 transition-colors"
                            data-testid={`project-card-${project.id}`}
                        >
                            <div className="flex justify-between items-start mb-4">
                                <h3 className="text-xl font-semibold text-white">{project.name}</h3>
                                <span
                                    className={`px-2 py-1 text-xs rounded-full ${project.priority === "High"
                                            ? "bg-red-500/20 text-red-400"
                                            : project.priority === "Medium"
                                                ? "bg-yellow-500/20 text-yellow-400"
                                                : "bg-green-500/20 text-green-400"
                                        }`}
                                >
                                    {project.priority}
                                </span>
                            </div>
                            <p className="text-slate-400 mb-4 h-12 overflow-hidden text-ellipsis">
                                {project.description}
                            </p>
                            <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-700">
                                <span className="text-sm text-slate-500">{project.status}</span>
                                <button
                                    onClick={() => handleDelete(project.id)}
                                    className="text-red-400 hover:text-red-300 text-sm font-medium"
                                    data-testid={`delete-project-${project.id}`}
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Create Modal */}
                {isModalOpen && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50" data-testid="create-modal">
                        <div className="bg-slate-800 rounded-2xl w-full max-w-lg p-6 border border-slate-700 shadow-xl">
                            <h2 className="text-2xl font-bold text-white mb-6">Create New Project</h2>
                            <form onSubmit={handleCreateProject}>
                                <div className="mb-4">
                                    <label className="block text-slate-300 mb-2 font-medium">Project Name</label>
                                    <input
                                        type="text"
                                        required
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        value={newProject.name}
                                        onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                                        data-testid="input-project-name"
                                    />
                                </div>

                                <div className="mb-4">
                                    <label className="block text-slate-300 mb-2 font-medium">Description</label>
                                    <textarea
                                        required
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 h-24"
                                        value={newProject.description}
                                        onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                                        data-testid="input-project-desc"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4 mb-6">
                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">Priority</label>
                                        <select
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            value={newProject.priority}
                                            onChange={(e) =>
                                                setNewProject({ ...newProject, priority: e.target.value as any })
                                            }
                                            data-testid="select-priority"
                                        >
                                            <option value="Low">Low</option>
                                            <option value="Medium">Medium</option>
                                            <option value="High">High</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">Status</label>
                                        <select
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            value={newProject.status}
                                            onChange={(e) =>
                                                setNewProject({ ...newProject, status: e.target.value as any })
                                            }
                                            data-testid="select-status"
                                        >
                                            <option value="Active">Active</option>
                                            <option value="Completed">Completed</option>
                                            <option value="On Hold">On Hold</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setIsModalOpen(false)}
                                        className="px-4 py-2 text-slate-300 hover:text-white"
                                        data-testid="cancel-create"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium"
                                        data-testid="confirm-create"
                                    >
                                        Create Project
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
