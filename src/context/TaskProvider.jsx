import { useReducer, useEffect, useCallback, useRef } from 'react';
import taskReducer, { initialState } from '../reducers/taskReducer';
import { TaskContext } from './TaskContext';
import { useAuth } from './AuthContext';

import {
    getTasks,
    createTask,
    updateTask,
    deleteTask
} from '../services/taskService';

function TaskProvider({ children }) {
    const [state, dispatch] = useReducer(taskReducer, initialState);
    const { user, loading: authLoading } = useAuth();
    const toggleVersions = useRef({});

    const loadTasks = useCallback(async () => {
        dispatch({ type: 'FETCH_START' });

        try {
            const data = await getTasks();

            dispatch({
                type: 'FETCH_SUCCESS',
                payload: data,
            });
        } catch (error) {
            dispatch({
                type: 'FETCH_ERROR',
                payload: error.message,
            });
        }
    }, []);

    const addTask = async (title) => {
        const newTask = await createTask({
            title,
            completed: false,
        });

        dispatch({
            type: 'ADD_TASK',
            payload: newTask,
        });

        return newTask;
    };

    const toggleTask = async (id) => {
        const optimisticTask = state.tasks.find(task => task.id === id);
        if (!optimisticTask) {
            throw new Error('Task not found');
        }
        toggleVersions.current[id] =
            (toggleVersions.current[id] || 0) + 1;
        const currentVersion = toggleVersions.current[id];
        const previousCompleted = optimisticTask.completed;
        dispatch({
            type: 'OPTIMISTIC_TOGGLE',
            payload: { id },
        });
        try {
            const updatedTask = await updateTask(id, !previousCompleted);
            if (currentVersion !== toggleVersions.current[id]) {
                return updatedTask;
            }
            dispatch({
                type: 'UPDATE_TASK',
                payload: updatedTask,
            });

            return updatedTask;
        } catch (error) {
            if (currentVersion === toggleVersions.current[id]) {
                dispatch({
                    type: 'ROLLBACK_TOGGLE',
                    payload: {
                        id,
                        completed: previousCompleted,
                    },
                });
            }
            throw error;
        }
    };

    const removeTask = async (id) => {
        await deleteTask(id);

        delete toggleVersions.current[id];

        dispatch({
            type: 'DELETE_TASK',
            payload: id,
        });
    };

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            dispatch({ type: 'RESET_TASKS' });
            return;
        }
        loadTasks();
    }, [user?.id, authLoading, loadTasks]);

    return (
        <TaskContext.Provider value={{ ...state, addTask, toggleTask, removeTask }}>
            {children}
        </TaskContext.Provider>
    );
}

export default TaskProvider;