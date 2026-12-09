import type { Dictionary } from "@/lib/i18n/types";

/** French UI strings. Typed against the English dictionary so keys stay in sync. */
export const fr: Dictionary = {
  // ── Navigation & chrome ────────────────────────────────────────────────
  "nav.home": "Accueil",
  "nav.projects": "Projets",
  "nav.stats": "Statistiques",
  "nav.experience": "Parcours",
  "nav.contact": "Contact",
  "nav.main": "Navigation principale",
  "nav.footer": "Navigation de pied de page",
  "nav.searchProjects": "Rechercher un projet",
  "nav.openMenu": "Ouvrir le menu",
  "nav.closeMenu": "Fermer le menu",
  "nav.homeAria": "Accueil",
  "nav.skip": "Aller au contenu",

  "theme.toggle": "Changer de thème",
  "theme.light": "Clair",
  "theme.dark": "Sombre",
  "theme.system": "Système",

  "lang.switch": "Changer de langue",
  "lang.label": "Langue",

  // ── Hero ───────────────────────────────────────────────────────────────
  "hero.downloadCv": "Télécharger le CV",
  "hero.commits": "Commits",
  "hero.repos": "Dépôts",
  "hero.followers": "Abonnés",
  "hero.scrollAbout": "Faire défiler vers la section à propos",
  "hero.avatarAlt": "Photo de profil de {name}",
  "hero.terminalAria": "Présentation en terminal : {username}, {title}",
  "hero.deployed": "✓ déployé en production — en direct depuis GitHub",
  "hero.updated": "→ portfolio mis à jour automatiquement ✦",
  "home.projectCount": "{count} projets disponibles sur GitHub",

  // ── About ──────────────────────────────────────────────────────────────
  "about.eyebrow": "À propos",
  "about.title": "Ingénieur le jour, bâtisseur la nuit",
  "about.description": "Une courte introduction : qui je suis et comment je travaille.",
  "about.basedIn": "Basé à",
  "about.currentRole": "Poste actuel",
  "about.email": "E-mail",
  "about.focus": "Spécialité",
  "about.focusValue": "Applications web · Outils développeur",
  "about.githubProfile": "Voir le profil GitHub",
  "about.stars": "Étoiles GitHub",
  "about.followers": "Abonnés",
  "about.repos": "Dépôts",
  "about.commits": "Commits",
  "about.avatarAlt": "Avatar de {name}",
  "about.cardBio": "Une courte introduction : qui je suis et comment je travaille.",

  // ── Skills ─────────────────────────────────────────────────────────────
  "skills.eyebrow": "Compétences",
  "skills.title": "Ma boîte à outils",
  "skills.description":
    "Les technologies que j’utilise au quotidien pour concevoir, développer et livrer des logiciels en production.",

  // ── Featured projects ──────────────────────────────────────────────────
  "featured.eyebrow": "Projets phares",
  "featured.title": "Ce que je construis",
  "featured.description":
    "Sélectionnés automatiquement depuis mon GitHub — classés selon la documentation, l’activité, les étoiles et plus encore. Aucune sélection manuelle.",
  "featured.viewAll": "Voir tous les projets",

  // ── Experience & education ─────────────────────────────────────────────
  "experience.eyebrow": "Expérience",
  "experience.title": "Où j’ai travaillé",
  "experience.description":
    "Concevoir des produits de bout en bout — du premier commit à la production.",
  "experience.now": "Aujourd’hui",
  "education.eyebrow": "Formation",
  "education.title": "Comment j’ai appris à construire",

  // ── Contact ────────────────────────────────────────────────────────────
  "contact.eyebrow": "Contact",
  "contact.title": "Construisons quelque chose ensemble",
  "contact.description":
    "Un projet en tête, un poste à pourvoir, ou juste envie de dire bonjour ? Ma boîte mail est toujours ouverte.",
  "contact.available": "Disponible actuellement",
  "contact.replyTime": "Je réponds généralement sous 24 heures",
  "contact.email": "E-mail",
  "contact.github": "GitHub",
  "contact.location": "Localisation",
  "contact.name": "Nom",
  "contact.message": "Message",
  "contact.namePlaceholder": "Ada Lovelace",
  "contact.messagePlaceholder": "Parlez-moi de votre projet…",
  "contact.send": "Envoyer le message",
  "contact.sending": "Envoi…",
  "contact.success": "Message envoyé — merci !",
  "contact.mailSubject": "Message de {name}",
  "contact.error":
    "Une erreur est survenue — votre client mail aurait dû s’ouvrir à la place.",

  // ── Footer ─────────────────────────────────────────────────────────────
  "footer.builtWith": "Construit avec Next.js, Tailwind CSS et l’API GitHub.",
  "footer.synced": "Synchronisé en direct depuis",
  "footer.backToTop": "Retour en haut",
  "footer.refresh": "Actualiser les données",
  "footer.rights": "Tous droits réservés.",

  // ── Projects list ──────────────────────────────────────────────────────
  "projects.metaDescription":
    "Découvrez tous les projets open source de {name} — avec recherche, filtres et tri par étoiles, activité ou nom.",
  "projects.metaTitle": "Projets",
  "projects.title": "Tous les projets",
  "projects.pageDescription":
    "Tous les dépôts utiles de mon GitHub, sélectionnés automatiquement par le moteur de notation. Recherchez, filtrez par langage et triez à votre façon.",
  "projects.allProjectsBy": "Projets open source de {name}",
  "projects.searchPlaceholder": "Rechercher par nom, description ou sujet…",
  "projects.searchAria": "Rechercher des projets",
  "projects.sortAria": "Trier les projets",
  "projects.sortNewest": "Plus récents",
  "projects.sortStars": "Plus d’étoiles",
  "projects.sortUpdated": "Mis à jour récemment",
  "projects.sortName": "Nom (A–Z)",
  "projects.all": "Tous",
  "projects.filterAria": "Filtrer par langage",
  "projects.countOne": "{count} projet",
  "projects.countMany": "{count} projets",
  "projects.countLanguage": " en {language}",
  "projects.countQuery": " correspondant à « {query} »",
  "projects.emptyTitle": "Aucun projet trouvé",
  "projects.emptyBody":
    "Essayez une autre recherche, ou un nouveau dépôt sur GitHub — il apparaîtra ici automatiquement.",
  "projects.clear": "Effacer les filtres",
  "projects.loadMore": "Charger plus ({count} restants)",

  // ── Project card ───────────────────────────────────────────────────────
  "card.openProject": "Ouvrir la page du projet {name}",
  "card.noDescription": "Aucune description fournie.",
  "card.stars": "Étoiles",
  "card.forks": "Forks",
  "card.lastUpdate": "Dernière mise à jour",
  "card.details": "Détails",
  "card.github": "GitHub",
  "card.demo": "Démo",
  "card.openGithub": "Ouvrir {name} sur GitHub",
  "card.openDemo": "Ouvrir la démo de {name}",
  "card.featured": "Projet phare",

  // ── 404 / error ────────────────────────────────────────────────────────
  "notFound.title": "Page introuvable",
  "notFound.description": "Cette page n’existe pas ou a été déplacée.",
  "notFound.code": "404",
  "notFound.lead": "Cette page a",
  "notFound.leadAccent": "disparu",
  "notFound.body":
    "La page que vous cherchez n’existe pas ou a été déplacée. Revenons au travail de {name}.",
  "notFound.back": "Retour à l’accueil",

  "error.title": "Une erreur est survenue",
  "error.code": "500",
  "error.lead": "Cette page a rencontré un",
  "error.leadAccent": "problème",
  "error.body":
    "Une erreur inattendue est survenue. L’incident a été enregistré — réessayez, tout devrait rentrer dans l’ordre.",
  "error.retry": "Réessayer",

  // ── Stats page ─────────────────────────────────────────────────────────
  "stats.metaTitle": "Statistiques GitHub",
  "stats.metaDescription":
    "Statistiques GitHub en direct de {name} : contributions, étoiles, dépôts, langages et activité récente.",
  "stats.title": "Statistiques GitHub",
  "stats.description":
    "Données en direct de mon profil GitHub — actualisées automatiquement. Aucun graphique n’a été maltraité pour créer cette page.",
  "stats.starsEarned": "Étoiles gagnées",
  "stats.forks": "Forks",
  "stats.publicRepos": "Dépôts publics",
  "stats.followers": "Abonnés",
  "stats.commits": "Commits",
  "stats.joined": "Inscrit le {date}",
  "stats.following": "Abonnements : {count}",
  "stats.contributions": "Activité de contribution",
  "stats.languages": "Répartition des langages",
  "stats.recentActivity": "Activité récente",
  "stats.avatarAlt": "Avatar de {name}",

  // ── Project detail ─────────────────────────────────────────────────────
  "detail.notFound": "Projet introuvable",
  "detail.openSourceBy": "Projet open source de {name}",
  "detail.allProjects": "Tous les projets",
  "detail.viewGithub": "Voir sur GitHub",
  "detail.liveDemo": "Démo en ligne",
  "detail.watchers": "Observateurs",
  "detail.commits": "Commits",
  "detail.releases": "Versions",
  "detail.updated": "Mis à jour",
  "detail.created": "Créé le {date}",
  "detail.summary": "Résumé",
  "detail.readme": "README",
  "detail.viewOnGithub": "Voir sur GitHub ↗",
  "detail.noReadme": "Ce dépôt n’a pas encore de README.",
  "detail.commitActivity": "Activité de commits",
  "detail.languages": "Langages",
  "detail.latestRelease": "Dernière version",
  "detail.recently": "récemment",
  "detail.topContributors": "Principaux contributeurs",
  "detail.commitCount": "{count} commits",
  "detail.related": "Projets similaires",

  // ── Charts, quality & views ────────────────────────────────────────────
  "charts.commits": "{count} commits",
  "charts.last52": "52 dernières semaines",
  "charts.weekTooltip": "Semaine {week} : {count} commits",
  "charts.commitAria": "Graphique des commits pour {repo}",
  "charts.commitUnavailable": "Activité de commits indisponible pour {repo}.",
  "charts.languageUnavailable": "Données de langages indisponibles.",
  "charts.languageAria": "Répartition des langages : {list}",
  "quality.title": "Rapport de qualité",
  "quality.scoreTitle": "{percent} % du score maximal possible",
  "quality.sectioned": "README structuré",
  "quality.badges": "Badges",
  "quality.ci": "CI mentionnée",
  "quality.tests": "Tests mentionnés",
  "quality.chars": "{count} caractères de documentation",
  "quality.footer":
    "Note automatique basée sur la documentation, l’activité, l’engagement et la maintenance. Les poids sont configurables dans config/scoring.ts.",
  "quality.factor.readme": "Documentation",
  "quality.factor.readmeDesc": "Indique si le dépôt possède un README.",
  "quality.factor.website": "Site en ligne",
  "quality.factor.websiteDesc": "Indique si une page d’accueil ou une URL en ligne est définie.",
  "quality.factor.description": "Description",
  "quality.factor.descriptionDesc": "Indique si le dépôt possède une description.",
  "quality.factor.recentActivity": "Activité récente",
  "quality.factor.recentActivityDesc":
    "Indique si le projet a reçu des commits au cours des 90 derniers jours.",
  "quality.factor.stars": "Étoiles",
  "quality.factor.starsDesc": "Étoiles obtenues sur GitHub.",
  "quality.factor.topics": "Sujets",
  "quality.factor.topicsDesc": "Sujets GitHub pour la découvrabilité.",
  "quality.factor.license": "Licence",
  "quality.factor.licenseDesc": "Indique si une licence open source est déclarée.",
  "quality.factor.forks": "Forks",
  "quality.factor.forksDesc": "Forks réalisés par d’autres développeurs.",
  "quality.factor.commits": "Historique de commits",
  "quality.factor.commitsDesc": "Nombre de commits sur la branche par défaut.",
  "quality.factor.releases": "Versions",
  "quality.factor.releasesDesc": "Versions publiées.",
  "views.title": "Vues de la page",
  "views.count": "{count} vues",

  // ── Contribution graph ─────────────────────────────────────────────────
  "contribution.requiresToken":
    "Les données de contribution nécessitent un GITHUB_TOKEN (GraphQL). Ajoutez-le pour voir ce graphique.",
  "contribution.total": "{total} contributions sur l’année écoulée",
  "contribution.range": "{year} — aujourd’hui",
  "contribution.aria": "Graphique de contributions : {total} contributions sur l’année écoulée",
  "contribution.dayTooltip": "{date} : {count} contributions",
  "contribution.less": "Moins",
  "contribution.more": "Plus",
  "contribution.busiest": "Jour le plus actif : {count}",
  "contribution.bestDay": "meilleur jour : {count}",

  // ── AI assistant ───────────────────────────────────────────────────────
  "assistant.name": "Demander à Yassir",
  "assistant.open": "Ouvrir Demander à Yassir",
  "assistant.close": "Fermer Demander à Yassir",
  "assistant.closePanel": "Fermer l’assistant",
  "assistant.dialogDescription":
    "Des réponses tirées de ce portfolio — compétences, projets, expérience.",
  "assistant.pageEyebrow": "Assistant IA",
  "assistant.pageDescription":
    "Posez des questions sur les compétences, les projets, l’expérience, l’activité GitHub ou le contact — chaque réponse s’appuie sur les vraies données de ce portfolio.",
  "assistant.downloadCv": "Télécharger le CV",
  "assistant.preferEmail": "Vous préférez l’e-mail ? Contactez {name} directement.",
  "assistant.noteStrong": "Note :",
  "assistant.note":
    "l’assistant ne connaît que ce qui est publié dans ce portfolio. Il n’a accès ni aux données privées, ni aux jetons, ni à la configuration, et peut parfois se tromper — surtout sur ce qui n’est pas affiché ici.",
  "assistant.compareJob": "Comparer une offre avec Yassir",
  "assistant.logLabel": "Conversation avec Demander à Yassir",
  "assistant.emptyTitle": "Posez n’importe quelle question sur Yassir",
  "assistant.emptyBody":
    "Les réponses viennent de ce portfolio — compétences, projets, expérience et plus.",
  "assistant.retry": "Réessayer",
  "assistant.inputLabel": "Posez une question sur Yassir",
  "assistant.placeholder": "Posez une question sur Yassir…",
  "assistant.stop": "Arrêter la génération",
  "assistant.send": "Envoyer le message",
  "assistant.powered":
    "Propulsé par le portfolio — Entrée pour envoyer, Maj+Entrée pour une nouvelle ligne",
  "assistant.clear": "Effacer",
  "assistant.modeGroup": "Mode de l’assistant",
  "assistant.modeExplore": "Explorer",
  "assistant.modeRecruiter": "Recruteur",
  "assistant.thinking": "Réflexion…",
  "assistant.unavailable":
    "L’assistant IA est temporairement indisponible. Vous pouvez toujours explorer les projets et l’expérience de Yassir.",
  "assistant.viewProject": "Voir {name}",
  "assistant.viewGithub": "Voir GitHub",
  "assistant.contact": "Contacter Yassir",
  "assistant.metaTitle": "Assistant IA",
  "assistant.jobTitle": "Comparer une offre avec Yassir",
  "assistant.jobDescription":
    "Collez une description de poste — l’assistant la compare aux vraies données du portfolio et signale les correspondances et les écarts.",
  "assistant.jobLabel": "Description du poste",
  "assistant.jobPlaceholder": "Collez la description du poste ici…",
  "assistant.jobAnalyzing": "Analyse…",
  "assistant.jobAnalyze": "Analyser la compatibilité",
  "assistant.jobStop": "Arrêter",
  "assistant.jobResult": "Résultat",
  "assistant.jobNote":
    "L’estimation est un score approximatif fondé uniquement sur les preuves du portfolio — pas une probabilité d’embauche. Tout élément sans preuve dans le portfolio est signalé comme non démontré.",
  "assistant.metaDescription":
    "Demandez à {name} — un assistant IA qui répond aux questions sur ses compétences, projets, expérience, formation et coordonnées, à partir des vraies données du portfolio.",

  // ── Command palette ────────────────────────────────────────────────────
  "palette.title": "Palette de commandes",
  "palette.description": "Rechercher des projets et des actions rapides",
  "palette.searchPlaceholder": "Rechercher des projets, des actions…",
  "palette.searchAria": "Rechercher",
  "palette.allProjects": "Tous les projets",
  "palette.stats": "Statistiques GitHub",
  "palette.openGithub": "Ouvrir GitHub — {username}",
  "palette.copyEmail": "Copier l’adresse e-mail",
  "palette.themeLight": "Passer en mode clair",
  "palette.themeDark": "Passer en mode sombre",
  "palette.noResults": "Aucun résultat pour « {query} »",
  "palette.noDescription": "Aucune description",
  "palette.results": "Résultats",
  "palette.navigate": "naviguer",
  "palette.open": "ouvrir",
  "palette.synced": "{count} projets synchronisés",
};
