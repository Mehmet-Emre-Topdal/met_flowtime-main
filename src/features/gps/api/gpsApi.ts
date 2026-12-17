import { baseApi } from "@/store/api/baseApi";
import { GpsDto, GpsCreateInput, GpsUpdateInput, GpsMajorMoveInput, GpsMajorMoveUpdate, applyMajorMoveUpdate } from "@/types/gps";

export const gpsApi = baseApi.injectEndpoints({
    overrideExisting: true,
    endpoints: (builder) => ({

        getGps: builder.query<GpsDto[], string>({
            query: () => 'gps',
            transformResponse: (response: { gps: GpsDto[] }) => response.gps,
            providesTags: ["Gps"],
        }),

        createGps: builder.mutation<{ success: boolean; id: string }, GpsCreateInput>({
            query: (gps) => ({
                url: 'gps',
                method: 'POST',
                body: gps,
            }),
            invalidatesTags: ["Gps"],
        }),

        updateGps: builder.mutation<{ success: boolean }, { gpsId: string; updates: GpsUpdateInput }>({
            query: ({ gpsId, updates }) => ({
                url: `gps/${gpsId}`,
                method: 'PUT',
                body: updates,
            }),
            invalidatesTags: ["Gps"],
        }),

        deleteGps: builder.mutation<{ success: boolean }, { gpsId: string }>({
            query: ({ gpsId }) => ({
                url: `gps/${gpsId}`,
                method: 'DELETE',
            }),
            invalidatesTags: ["Gps"],
        }),

        addMajorMove: builder.mutation<{ success: boolean }, { gpsId: string; move: GpsMajorMoveInput }>({
            query: ({ gpsId, move }) => ({
                url: `gps/${gpsId}/moves`,
                method: 'POST',
                body: move,
            }),
            invalidatesTags: ["Gps"],
        }),

        updateMajorMove: builder.mutation<{ success: boolean }, { gpsId: string; moveId: string } & GpsMajorMoveUpdate>({
            query: ({ gpsId, ...body }) => ({
                url: `gps/${gpsId}/moves`,
                method: 'PUT',
                body,
            }),
            async onQueryStarted({ gpsId, moveId, ...updates }, { dispatch, queryFulfilled, getState }) {
                const state = getState() as { auth?: { user?: { uid?: string } } };
                const userId = state.auth?.user?.uid;
                if (!userId) return;

                const gpsPatch = dispatch(
                    gpsApi.util.updateQueryData("getGps", userId, (draft) => {
                        const gps = draft.find(item => item.id === gpsId);
                        if (!gps) return;
                        gps.majorMoves = gps.majorMoves.map(move => (move.id === moveId ? applyMajorMoveUpdate(move, updates) : move));
                    })
                );

                try {
                    await queryFulfilled;
                } catch {
                    gpsPatch.undo();
                }
            },
            invalidatesTags: ["Gps"],
        }),

        removeMajorMove: builder.mutation<{ success: boolean }, { gpsId: string; moveId: string }>({
            query: ({ gpsId, moveId }) => ({
                url: `gps/${gpsId}/moves?moveId=${moveId}`,
                method: 'DELETE',
            }),
            invalidatesTags: ["Gps"],
        }),
    }),
});

export const {
    useGetGpsQuery,
    useCreateGpsMutation,
    useUpdateGpsMutation,
    useDeleteGpsMutation,
    useAddMajorMoveMutation,
    useUpdateMajorMoveMutation,
    useRemoveMajorMoveMutation,
} = gpsApi;
