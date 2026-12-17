<?php
// Alleen voor de lokale Moodle 5.1 in Docker (localhost:9081), nooit voor productie.
// Registreert Open E-lab (dev op :3020) als LTI 1.3-tool en maakt
// een proefcursus met een leraar en een cursist. Wachtwoorden gaan naar /tmp/lti-proef.txt.
//
// Gebruik:
//   docker cp .lti-lokaal/lti-tool.pub.pem moodle51:/tmp/
//   docker cp scripts/lti/moodle-registreer.php moodle51:/tmp/r.php
//   docker exec moodle51 php /tmp/r.php
// Zet daarna CLIENT_ID en DEPLOYMENT_ID in .lti-lokaal/lti-env.json (moodleUrl weglaten).
define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->dirroot . '/mod/lti/locallib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/user/lib.php');
require_once($CFG->libdir . '/enrollib.php');

global $DB;
\core\session\manager::set_user(get_admin());

// Een tweede proefserver (op een andere poort) registreer je als aparte
// tool: docker exec -e LTI_TOOL=http://localhost:3021 -e LTI_NAAM="Open E-lab (3021)" ...
$tool = getenv('LTI_TOOL') ?: 'http://localhost:3020';
$naam = getenv('LTI_NAAM') ?: 'Open E-lab (lokaal)';

if ($oud = $DB->get_record('lti_types', ['name' => $naam])) {
    lti_delete_type($oud->id);
}

$type = new stdClass();
$type->state = LTI_TOOL_STATE_CONFIGURED;
$type->name = $naam;
$type->baseurl = $tool . '/api/lti/launch';
$type->coursevisible = LTI_COURSEVISIBLE_ACTIVITYCHOOSER;
$type->ltiversion = LTI_VERSION_1P3;
$type->clientid = random_string(15);
$type->description = 'Oefeningen en mappen uit Open E-lab';

$config = new stdClass();
$config->lti_toolurl = $tool . '/api/lti/launch';
$config->lti_ltiversion = LTI_VERSION_1P3;
$config->lti_clientid = $type->clientid;
$config->lti_keytype = LTI_RSA_KEY;
$config->lti_publickey = file_get_contents('/tmp/lti-tool.pub.pem');
$config->lti_publickeyset = '';
$config->lti_initiatelogin = $tool . '/api/lti/login';
$config->lti_redirectionuris = $tool . '/api/lti/launch';
$config->lti_contentitem = 1;
$config->lti_toolurl_ContentItemSelectionRequest = $tool . '/api/lti/launch';
$config->lti_launchcontainer = LTI_LAUNCH_CONTAINER_EMBED_NO_BLOCKS;
$config->lti_coursevisible = LTI_COURSEVISIBLE_ACTIVITYCHOOSER;
$config->lti_sendname = LTI_SETTING_ALWAYS;
$config->lti_sendemailaddr = LTI_SETTING_ALWAYS;
// Cijfers: de leraar kiest per activiteit. Een oefening op punten zet bij Deep Linking zelf
// een cijferkolom; Open E-lab zet er de score in (Assignment and Grade Services, alleen synchroniseren).
$config->lti_acceptgrades = LTI_SETTING_DELEGATE;
$config->ltiservice_gradesynchronization = 1;
$config->lti_forcessl = 0;
// Het icoon in de activiteitenkiezer en naast elke activiteit in de cursus. De browser haalt
// het op, niet Moodle; secureicon geldt voor een Moodle op https.
$config->lti_icon = $tool . '/icon.svg';
$config->lti_secureicon = $tool . '/icon.svg';

$typeid = lti_add_type($type, $config);
$opgeslagen = $DB->get_record('lti_types', ['id' => $typeid]);

// Proefcursus met een leraar en een cursist, met adressen uit proefmateriaal.mjs (domein voorbeeld.school).
$cursus = $DB->get_record('course', ['shortname' => 'LTIPROEF']);
if (!$cursus) {
    $cursus = create_course((object) [
        'fullname' => 'LTI-proef Open E-lab', 'shortname' => 'LTIPROEF', 'category' => 1, 'format' => 'topics',
    ]);
}

$wachtwoorden = [];
$mensen = [
    ['ltileraar', 'Lien', 'Proef', 'lproef@voorbeeld.school', 'editingteacher'],
    ['lticursist', 'Cas', 'Proef', 's900001@voorbeeld.school', 'student'],
];
$manual = enrol_get_plugin('manual');
$instantie = $DB->get_record('enrol', ['courseid' => $cursus->id, 'enrol' => 'manual'], '*', MUST_EXIST);
foreach ($mensen as [$gebruikersnaam, $voornaam, $achternaam, $email, $rol]) {
    $ww = 'Pr0ef!' . random_string(10);
    $wachtwoorden[] = "$gebruikersnaam $ww";
    if ($u = $DB->get_record('user', ['username' => $gebruikersnaam])) {
        update_internal_user_password($u, $ww);
    } else {
        $id = user_create_user((object) [
            'username' => $gebruikersnaam, 'firstname' => $voornaam, 'lastname' => $achternaam,
            'email' => $email, 'password' => $ww, 'auth' => 'manual', 'confirmed' => 1,
            'mnethostid' => $CFG->mnet_localhost_id,
        ]);
        $u = $DB->get_record('user', ['id' => $id]);
    }
    $rolid = $DB->get_field('role', 'id', ['shortname' => $rol]);
    $manual->enrol_user($instantie, $u->id, $rolid);
}
file_put_contents('/tmp/lti-proef.txt', implode("\n", $wachtwoorden) . "\n");

echo "CLIENT_ID={$opgeslagen->clientid}\n";
echo "DEPLOYMENT_ID={$typeid}\n";
echo "COURSE_ID={$cursus->id}\n";
echo "WWWROOT={$CFG->wwwroot}\n";
