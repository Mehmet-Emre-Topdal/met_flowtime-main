import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAppDispatch } from "@/hooks/storeHooks";
import { setUser, setLoading } from "@/features/auth/slices/authSlice";
import { UserDto } from "@/types/auth";
import { useAssignTaskCollectionsMutation, useResetDailyTasksMutation } from "@/features/kanban/api/tasksApi";

export const useAuthInit = () => {
    const dispatch = useAppDispatch();
    const [resetDailyTasks] = useResetDailyTasksMutation();
    const [assignTaskCollections] = useAssignTaskCollectionsMutation();

    useEffect(() => {
        if (!auth) {
            dispatch(setLoading(false));
            return;
        }
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            if (user) {
                const userDto: UserDto = {
                    uid: user.uid,
                    email: user.email,
                    displayName: user.displayName,
                    photoURL: user.photoURL,
                };
                dispatch(setUser(userDto));
                resetDailyTasks(user.uid);
                assignTaskCollections(user.uid);
            } else {
                dispatch(setUser(null));
            }
            dispatch(setLoading(false));
        });

        return () => unsubscribe();
    }, [dispatch, resetDailyTasks, assignTaskCollections]);
};
