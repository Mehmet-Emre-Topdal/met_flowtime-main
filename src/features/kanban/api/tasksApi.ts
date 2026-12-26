import { baseApi } from "@/store/api/baseApi";
import { TaskDto, TaskCreateInput, TaskStatus, TaskUpdateInput, normalizeRepeatDays } from "@/types/task";

export const tasksApi = baseApi.injectEndpoints({
    overrideExisting: true,
    endpoints: (builder) => ({

        getTasks: builder.query<TaskDto[], string>({
            query: () => 'tasks',
            transformResponse: (response: { tasks: TaskDto[] }) => response.tasks,
            providesTags: ["Task"],
        }),

        createTask: builder.mutation<{ success: boolean; id: string }, { userId: string; task: TaskCreateInput; order: number }>({
            query: ({ task, order }) => ({
                url: 'tasks',
                method: 'POST',
                body: { task, order },
            }),
            invalidatesTags: ["Task"],
        }),

        updateTaskNumeric: builder.mutation<{ success: boolean }, { taskId: string; remainingCount: number; status?: TaskStatus }>({
            query: ({ taskId, remainingCount, status }) => ({
                url: `tasks/${taskId}`,
                method: 'PUT',
                body: status === undefined ? { remainingCount } : { remainingCount, status },
            }),
            async onQueryStarted({ taskId, remainingCount, status }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", userId, (draft) => {
                        const task = draft.find(t => t.id === taskId);
                        if (task) {
                            task.remainingCount = remainingCount;
                            if (status !== undefined) {
                                task.statusBeforeDone = status === 'done' && task.status !== 'done' ? task.status : null;
                                task.status = status;
                            }
                        }
                    })
                );
                try {
                    await queryFulfilled;
                } catch {
                    patchResult.undo();
                }
            },
            invalidatesTags: ["Task"],
        }),

        updateTask: builder.mutation<{ success: boolean }, { taskId: string; updates: TaskUpdateInput }>({
            query: ({ taskId, updates }) => ({
                url: `tasks/${taskId}`,
                method: 'PUT',
                body: updates,
            }),
            async onQueryStarted({ taskId, updates }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", userId, (draft) => {
                        const task = draft.find(t => t.id === taskId);
                        if (task) {
                            task.title = updates.title;
                            task.description = updates.description;
                            if (updates.isDaily !== undefined) {
                                task.isDaily = updates.isDaily;
                            }
                            if (updates.repeat !== undefined) {
                                task.repeat = updates.repeat;
                                task.repeatDays = updates.repeat === 'weekly' ? normalizeRepeatDays(updates.repeatDays) : [];
                            }
                            if (updates.resetWeekly !== undefined) {
                                task.resetWeekly = updates.resetWeekly;
                            }
                            if (updates.repeat !== undefined || updates.resetWeekly !== undefined) {
                                task.isDaily = task.repeat !== null || task.resetWeekly;
                            }
                            if (updates.isNumeric !== undefined) {
                                task.isNumeric = updates.isNumeric;
                            }
                            if (updates.targetCount !== undefined) {
                                task.targetCount = updates.targetCount;
                            }
                            if (updates.remainingCount !== undefined) {
                                task.remainingCount = updates.remainingCount;
                            }
                            if (updates.collectionId !== undefined) {
                                task.collectionId = updates.collectionId;
                            }
                            if (updates.date !== undefined) {
                                if (updates.date !== task.date) task.dayOrder = null;
                                task.date = updates.date;
                            }
                        }
                    })
                );
                try {
                    await queryFulfilled;
                } catch {
                    patchResult.undo();
                }
            },
            invalidatesTags: ["Task"],
        }),

        updateTaskStatus: builder.mutation<{ success: boolean }, { taskId: string; status: string }>({
            query: ({ taskId, status }) => ({
                url: `tasks/${taskId}`,
                method: 'PUT',
                body: { status },
            }),
            async onQueryStarted({ taskId, status }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", userId, (draft) => {
                        const task = draft.find(t => t.id === taskId);
                        if (task) {
                            task.status = status as TaskDto["status"];
                            task.completedAt = status === "done" ? new Date().toISOString() : null;
                        }
                    })
                );
                try {
                    await queryFulfilled;
                } catch {
                    patchResult.undo();
                }
            },
            invalidatesTags: ["Task"],
        }),

        archiveTask: builder.mutation<{ success: boolean }, { taskId: string }>({
            query: ({ taskId }) => ({
                url: `tasks/${taskId}/archive`,
                method: 'POST',
            }),
            async onQueryStarted({ taskId }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", userId, (draft) => {
                        const index = draft.findIndex(t => t.id === taskId);
                        if (index !== -1) {
                            draft.splice(index, 1);
                        }
                    })
                );
                try {
                    await queryFulfilled;
                } catch {
                    patchResult.undo();
                }
            },
            invalidatesTags: ["Task"],
        }),

        updateTaskDates: builder.mutation<{ success: boolean }, { changes: { taskId: string; date: string | null; dayOrder?: number | null }[] }>({
            async queryFn({ changes }, _api, _extraOptions, baseQuery) {
                const results = await Promise.all(
                    changes.map(({ taskId, date, dayOrder }) => baseQuery({ url: `tasks/${taskId}`, method: 'PUT', body: dayOrder === undefined ? { date } : { date, dayOrder } }))
                );
                const failedResult = results.find((result) => result.error);
                if (failedResult?.error) return { error: failedResult.error };
                return { data: { success: true } };
            },
            async onQueryStarted({ changes }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const changeByTaskId = new Map(changes.map((change) => [change.taskId, change]));
                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", userId, (draft) => {
                        draft.forEach((task) => {
                            const change = changeByTaskId.get(task.id);
                            if (!change) return;
                            task.date = change.date;
                            if (change.dayOrder !== undefined) task.dayOrder = change.dayOrder;
                        });
                    })
                );
                try {
                    await queryFulfilled;
                } catch {
                    patchResult.undo();
                }
            },
            invalidatesTags: ["Task"],
        }),

        archiveTasks: builder.mutation<{ success: boolean }, { taskIds: string[] }>({
            async queryFn({ taskIds }, _api, _extraOptions, baseQuery) {
                const results = await Promise.all(
                    taskIds.map((taskId) => baseQuery({ url: `tasks/${taskId}/archive`, method: 'POST' }))
                );
                const failedResult = results.find((result) => result.error);
                if (failedResult?.error) return { error: failedResult.error };
                return { data: { success: true } };
            },
            async onQueryStarted({ taskIds }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const archivedIds = new Set(taskIds);
                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", userId, (draft) =>
                        draft.filter(t => !archivedIds.has(t.id))
                    )
                );
                try {
                    await queryFulfilled;
                } catch {
                    patchResult.undo();
                }
            },
            invalidatesTags: ["Task"],
        }),

        updateTaskFocusTime: builder.mutation<{ success: boolean }, { taskId: string; additionalMinutes: number }>({
            query: ({ taskId, additionalMinutes }) => ({
                url: `tasks/${taskId}`,
                method: 'PUT',
                body: { additionalMinutes },
            }),
            invalidatesTags: ["Task"],
        }),

        deleteTask: builder.mutation<{ success: boolean }, { taskId: string }>({
            query: ({ taskId }) => ({
                url: `tasks/${taskId}`,
                method: 'DELETE',
            }),
            invalidatesTags: ["Task"],
        }),

        resetDailyTasks: builder.mutation<{ resetCount: number }, string>({
            query: () => ({
                url: 'tasks/reset-daily',
                method: 'POST',
            }),
            invalidatesTags: ["Task"],
        }),

        assignTaskCollections: builder.mutation<{ assignedCount: number }, string>({
            query: () => ({
                url: 'tasks/assign-collections',
                method: 'POST',
            }),
            invalidatesTags: ["Task"],
        }),
    }),
});

export const {
    useGetTasksQuery,
    useCreateTaskMutation,
    useUpdateTaskNumericMutation,
    useUpdateTaskMutation,
    useUpdateTaskStatusMutation,
    useArchiveTaskMutation,
    useUpdateTaskFocusTimeMutation,
    useDeleteTaskMutation,
    useResetDailyTasksMutation,
    useAssignTaskCollectionsMutation,
    useArchiveTasksMutation,
    useUpdateTaskDatesMutation,
} = tasksApi;
