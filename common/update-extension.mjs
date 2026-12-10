/**
 * This script updates an existing UI extension in the Akeneo PIM.
 *
 * It performs the following steps:
 * 1. Loads environment variables, including the `EXTENSION_UUID` of the extension to be updated.
 * 2. Builds a multipart/form-data payload containing the updated compiled JavaScript file (`dist/demo.js`).
 * 3. Sends a POST request (using a `_method=PATCH` override) to the Akeneo PIM API to update the extension.
 * 4. Confirms that the extension has been updated successfully.
 *
 * This script is intended to be used after the initial creation of the extension to push changes.
 *
 * Usage:
 * `node update-extension.mjs`
 */

import axios from 'axios';
import dotenv from 'dotenv';
import { createExtensionPayload } from './utils.mjs';
import fs from 'fs';
import path from 'path';

dotenv.config({override: true});

const {
    PIM_HOST,
    API_TOKEN,
    EXTENSION_UUID,
    PROJECT_PATH = process.cwd(),
} = process.env;

if (!PIM_HOST || !API_TOKEN) {
    console.error('Error: PIM_HOST and API_TOKEN must be set in your .env file.');
    process.exit(1);
}

if (!EXTENSION_UUID) {
    console.error('Error: EXTENSION_UUID is not set in your .env file. Please create an extension first.');
    process.exit(1);
}

const withCredentials = process.argv.includes('--with-credentials');

const configPath = path.join(PROJECT_PATH, 'extension_configuration.json');
const configuration = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const authHeaders = {Authorization: `Bearer ${API_TOKEN}`};

/**
 * Ajout local : restrictions de visibilité réglées dans le PIM
 * (onglet Permissions : groupes, « Filter by users ») et poids d'affichage.
 * Le payload du SDK ne les contient pas ; sans ce garde-fou, une mise à jour
 * pourrait les effacer et rendre l'extension visible par tous.
 */
const VISIBILITY_KEYS = ['userEmails', 'userGroup', 'weight'];

const fetchVisibility = async () => {
  const response = await axios.get(`${PIM_HOST}/api/rest/v1/ui-extensions`, {headers: authHeaders});
  const items = Array.isArray(response.data) ? response.data : (response.data?._embedded?.items ?? response.data?.items ?? []);
  const extension = items.find(item => item.uuid === EXTENSION_UUID);
  if (!extension) throw new Error(`Extension ${EXTENSION_UUID} introuvable dans le PIM.`);
  const config = extension.configuration ?? {};
  return {
    userEmails: Array.isArray(config.userEmails) ? config.userEmails : [],
    userGroup: Array.isArray(config.userGroup) ? config.userGroup : [],
    weight: config.weight ?? null,
  };
};

const appendVisibility = (payload, visibility) => {
  visibility.userEmails.forEach((email, index) => payload.append(`configuration[userEmails][${index}]`, String(email)));
  visibility.userGroup.forEach((group, index) => payload.append(`configuration[userGroup][${index}]`, String(group)));
  // Le poids n'est pas renvoyé : en multipart, l'API le refuse (« must be an integer »).
  // Il est tout de même comparé avant / après la mise à jour.
};

const sameVisibility = (before, after) =>
  VISIBILITY_KEYS.every(key => JSON.stringify(before[key]) === JSON.stringify(after[key]));

(async () => {
  try {
    const before = await fetchVisibility();
    const payload = createExtensionPayload(PROJECT_PATH, withCredentials, configuration);
    appendVisibility(payload, before);

    console.log(`Updating extension with UUID: ${EXTENSION_UUID} on ${PIM_HOST}...`);
    await axios.post(
        `${PIM_HOST}/api/rest/v1/ui-extensions/${EXTENSION_UUID}`,
        payload,
        {
            headers: {
            ...payload.getHeaders(),
                ...authHeaders,
            },
        }
    );
    console.log('Extension updated successfully!');

    const after = await fetchVisibility();
    if (!sameVisibility(before, after)) {
      console.error('ATTENTION : les restrictions de visibilité ont changé pendant la mise à jour.');
      console.error(`Avant : ${before.userEmails.length} e-mail(s), ${before.userGroup.length} groupe(s), poids ${before.weight}`);
      console.error(`Après : ${after.userEmails.length} e-mail(s), ${after.userGroup.length} groupe(s), poids ${after.weight}`);
      console.error('Vérifiez l’onglet Permissions de l’extension dans Système > Extensions.');
      process.exit(2);
    }
    console.log(
      `Restrictions de visibilité conservées : ${after.userEmails.length} e-mail(s), ${after.userGroup.length} groupe(s), poids ${after.weight}.`,
    );
  } catch (error) {
    console.error('Error updating extension:', error.response ? error.response.data : error.message);
    process.exit(1);
  }
})();
