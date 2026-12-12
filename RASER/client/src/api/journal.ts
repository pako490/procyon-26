import api from "./axios";

//==== WITHDRAW JOURNAL ====//

export async function withdrawJournal(journalId: number) {
    await api.delete(`/journals/${journalId}/withdraw`);
}