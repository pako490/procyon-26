import axios from "axios";
import api from "./axios";

//==== PUBLIC API CLIENT ====//

const publicApi = axios.create({
    baseURL: api.defaults.baseURL,
});

//==== GET RUBRIC ====//

export async function getRubric<T>(
    path: string,
    isPublic = false
): Promise<T> {
    const client = isPublic ? publicApi : api;

    const response = await client.get<T>(path);

    return response.data;
}