import { useState, useEffect } from 'react';
import { updateProfile } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { setUser } from '@/features/auth/slices/authSlice';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { useAppSelector, useAppDispatch } from '@/hooks/storeHooks';
import { updateConfig } from '@/features/timer/slices/timerSlice';
import { useUpdateUserConfigMutation } from '@/features/timer/api/timerApi';
import { UserConfig } from '@/types/config';
import { useTranslation } from 'react-i18next';
import { dialogPt } from '@/utils/dialogStyles';
import FlowIntervalsSettings from './FlowIntervalsSettings';
import GpsDisplaySettings from './GpsDisplaySettings';

interface SettingsModalProps {
    visible: boolean;
    onHide: () => void;
}

const SettingsModal = ({ visible, onHide }: SettingsModalProps) => {
    const { t } = useTranslation();
    const dispatch = useAppDispatch();
    const { config } = useAppSelector((state) => state.timer);
    const { user } = useAppSelector((state) => state.auth);
    const [updateUserConfig, { isLoading: isUpdating }] = useUpdateUserConfigMutation();
    const [localConfig, setLocalConfig] = useState<UserConfig>(config);
    const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
    const displayNameInput = displayNameDraft ?? user?.displayName ?? '';

    useEffect(() => {
        if (visible) setLocalConfig(config);
    }, [visible, config]);

    const saveDisplayName = async () => {
        const trimmedName = displayNameInput.trim();
        const currentUser = auth?.currentUser;
        if (!user || !currentUser || trimmedName === (user.displayName ?? '')) return;
        try {
            await updateProfile(currentUser, { displayName: trimmedName || null });
            dispatch(setUser({ ...user, displayName: trimmedName || null }));
        } catch (err) {
            console.error("Failed to update display name:", err);
        }
    };

    const closeWithoutSaving = () => {
        setDisplayNameDraft(null);
        onHide();
    };

    const handleSave = async () => {
        await saveDisplayName();
        setDisplayNameDraft(null);
        dispatch(updateConfig(localConfig));
        if (user?.uid) {
            try {
                await updateUserConfig({ uid: user.uid, config: localConfig }).unwrap();
            } catch (err) {
                console.error("Failed to sync config to Firebase:", err);
            }
        }
        onHide();
    };

    return (
        <Dialog
            header={t("settings.title")}
            visible={visible}
            onHide={closeWithoutSaving}
            className="w-full max-w-2xl bg-[#ffffff] border border-[#ededf2]"
            pt={dialogPt}
            footer={
                <div className="flex justify-end gap-3">
                    <Button label={t("common.cancel")} onClick={closeWithoutSaving} className="p-button-text text-[#6b6b75] hover:text-[#9494a0]" />
                    <Button
                        label={isUpdating ? t("common.loading") : t("settings.saveChanges")}
                        onClick={handleSave}
                        disabled={isUpdating}
                        className="btn-primary px-5"
                    />
                </div>
            }
        >
            <div className="flex flex-col gap-6 mt-2">
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="settings-display-name" className="text-sm font-semibold text-[#1d1d22]">{t("settings.displayName")}</label>
                    <p className="text-xs text-[#6b6b75]">{t("settings.displayNameDesc")}</p>
                    <input
                        id="settings-display-name"
                        value={displayNameInput}
                        onChange={(e) => setDisplayNameDraft(e.target.value)}
                        maxLength={40}
                        className="mt-1 w-full max-w-xs px-3 py-2 rounded-lg border border-[#e2e2ea] bg-[#ffffff] text-sm text-[#1d1d22] focus:outline-none focus:border-[#7c6cd4]"
                    />
                </div>

                <div className="h-px bg-[#ededf2]" />

                <FlowIntervalsSettings localConfig={localConfig} setLocalConfig={setLocalConfig} />

                <div className="h-px bg-[#ededf2]" />

                <GpsDisplaySettings localConfig={localConfig} setLocalConfig={setLocalConfig} />
            </div>
        </Dialog>
    );
};

export default SettingsModal;
