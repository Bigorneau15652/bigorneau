# Changelog / Journal des modifications

Each version has a short description in English, then in French. The text of a version is copied onto its release page on GitHub.
Chaque version a une courte description en anglais, puis en français. Le texte d'une version est recopié sur la page de sa release GitHub.

## 0.44.3

Fixed: an animated picture now keeps moving in the single-file HTML export. A GIF was already kept as it is, but an animated WebP (the format that Obsidian receives when a GIF is pasted from the Windows panel, Windows key + dot), an animated PNG or an animated AVIF larger than 700 KB was reduced and written again as a still picture, so only its first image remained. These formats are now recognised and kept as they are, whatever their size, and they are never taken for a panorama. The mode with a folder and separate media already kept the files as they are. The PDF and the printing still show the first image, since a PDF cannot play an animation.

Corrigé : une image animée reste maintenant animée dans l'export HTML en fichier unique. Un GIF était déjà repris tel quel, mais un WebP animé (le format que reçoit Obsidian quand un GIF est collé depuis le panneau de Windows, touche Windows + point), un PNG animé ou un AVIF animé de plus de 700 Ko était réduit et réécrit comme une image fixe, et il ne restait que sa première image. Ces formats sont maintenant reconnus et repris tels quels, quelle que soit leur taille, et ils ne sont jamais pris pour un panorama. Le mode avec dossier et médias séparés reprenait déjà les fichiers tels quels. Le PDF et l'impression montrent toujours la première image, puisqu'un PDF ne sait pas jouer une animation.

## 0.44.2

Changed: removal of unused code, with no change in what the plugin does. A function that nothing called (`sizePoints`) and twelve style rules for classes that no part of the plugin uses any more (the collapsible chapters of an old settings page, and a few leftovers of the map, links, modules, typography and chart windows) are deleted. Nothing that is shown or printed changes.

Modifié : suppression de code inutilisé, sans changement de ce que fait le plugin. Une fonction que rien n'appelait (`sizePoints`) et douze règles de style pour des classes que plus aucune partie du plugin n'utilise (les chapitres repliables d'une ancienne page de réglages, et quelques restes des fenêtres de la carte, des liens, des modules, de la typographie et des graphiques) sont supprimées. Rien de ce qui s'affiche ou s'imprime ne change.

## 0.44.1

Changed: code clean-up following the quality report of the Obsidian directory, with no change in what the plugin does. Unnecessary type assertions are removed, the deprecated `setWarning()` of buttons is replaced by `setDestructive()`, irregular spaces written in the source are replaced by escape sequences, and two `!important` of the printing style are replaced by more specific selectors. The four `!important` that remain (hiding the window while printing, resetting the reduction of a printed page that is set by the page itself, and hiding the Obsidian bars in Zen mode) answer rules or inline styles of Obsidian itself and are kept.

Modifié : nettoyage du code à la suite du rapport de qualité du répertoire d'Obsidian, sans changement de ce que fait le plugin. Les conversions de type inutiles sont retirées, la méthode `setWarning()` des boutons, devenue obsolète, est remplacée par `setDestructive()`, les espaces irrégulières écrites dans le code sont remplacées par des séquences d'échappement, et deux `!important` du style d'impression sont remplacés par des sélecteurs plus précis. Les quatre `!important` qui restent (masquage de la fenêtre pendant l'impression, annulation de la réduction d'une page imprimée posée par la page elle-même, et masquage des barres d'Obsidian en mode Zen) répondent à des règles ou à des styles en ligne d'Obsidian et sont conservés.

## 0.44.0

Added: a minimum, a maximum and a step of the graduations can now be chosen for the axes of a chart (bars, lines, areas, scatter and radar charts), in the chart editor or in the block with the lines `min:`, `max:` and `step:` (and `x-min:`, `x-max:` and `x-step:` for the horizontal axis of a scatter chart). A field left empty stays automatic. A value beyond the bounds is cut at the edge of the chart, as in a spreadsheet: a bar stops at the frame, a line leaves the frame without going past it, and the numbers shown stay true. A threshold line outside the bounds is not drawn. A choice that cannot work (a minimum that is not under the maximum, or a step that gives more than 50 graduations) is ignored.

Ajouté : on peut maintenant choisir un minimum, un maximum et un pas des graduations pour les axes d'un graphique (barres, courbes, aires, nuage de points et radar), dans l'éditeur de graphiques ou dans le bloc avec les lignes `min:`, `max:` et `step:` (et `x-min:`, `x-max:` et `x-step:` pour l'axe horizontal d'un nuage de points). Un champ laissé vide reste automatique. Une donnée qui dépasse les bornes est coupée au bord du graphique, comme dans un tableur : une barre s'arrête au cadre, une courbe sort du cadre sans le dépasser, et les nombres affichés restent vrais. Une ligne de seuil hors des bornes n'est pas dessinée. Un choix impossible (un minimum qui n'est pas inférieur au maximum, ou un pas qui donne plus de 50 graduations) est ignoré.

## 0.43.1

Added: a display formula written inside a callout (`> $$ ... $$`) is now drawn inside the box in the PDF, the preview, the printing and the HTML page, centred in the column of the box, instead of being printed as text. Only a media (video, audio, embedded page) inside a callout is still printed as text and reported.

Ajouté : une formule en bloc écrite dans un callout (`> $$ ... $$`) est maintenant dessinée dans le cadre, dans le PDF, l'aperçu, l'impression et la page HTML, centrée dans la colonne du cadre, au lieu d'être imprimée comme du texte. Seul un média (vidéo, audio, page intégrée) dans un callout est toujours imprimé comme du texte et signalé.

## 0.43.0

Added: pictures and tables written inside a callout (`> ![[photo.png|Caption]]`, `> | a | b |` lines) are now drawn inside the box in the PDF, the preview, the printing and the HTML page, instead of being printed as text. The picture fits the narrower column of the box, a picture or a table with a caption keeps its figure or table number and its place in the lists, and neither floats out of the box. The pictures of a callout are loaded like the others. A media or a display formula inside a callout is still printed as text and reported.

Ajouté : les images et les tableaux écrits dans un callout (lignes `> ![[photo.png|Légende]]`, `> | a | b |`) sont maintenant dessinés dans le cadre, dans le PDF, l'aperçu, l'impression et la page HTML, au lieu d'être imprimés comme du texte. L'image s'ajuste à la colonne plus étroite du cadre, une image ou un tableau avec légende garde son numéro de figure ou de tableau et sa place dans les listes, et aucun ne flotte hors du cadre. Les images d'un callout sont chargées comme les autres. Un média ou une formule en bloc dans un callout est toujours imprimé comme du texte et signalé.

## 0.42.0

Added: a Sketchnote button in the panel (movable and hideable like the others, offered only when the Sketchnote plugin is enabled). It runs the command Create a sketchnote in the note of Sketchnote version 1.2.0 or later: a window asks a name, the page is created in the folder of the pages of Sketchnote, its link is written alone on its line at the cursor of the note (`![[page.sketchnote|Name]]`) and the page opens in a pane on the right of the note. The export (PDF, HTML, print) prints the sketchnote with the picture that Sketchnote writes beside the page at each save. Bigorneau still never reads the .sketchnote file itself.

Ajouté : un bouton Sketchnote dans le panneau (déplaçable et masquable comme les autres, proposé seulement quand le plugin Sketchnote est activé). Il lance la commande Créer un sketchnote dans la note de Sketchnote, version 1.2.0 ou plus : une fenêtre demande un nom, la page est créée dans le dossier des pages de Sketchnote, son lien est écrit seul sur sa ligne à l'endroit du curseur de la note (`![[page.sketchnote|Nom]]`) et la page s'ouvre dans un volet à droite de la note. L'export (PDF, HTML, impression) imprime le sketchnote avec l'image que Sketchnote écrit à côté de la page à chaque enregistrement. Bigorneau ne lit toujours jamais le fichier .sketchnote lui-même.

## 0.41.0

Added: the sketchnotes of the Sketchnote plugin can be put in a note and printed like an Excalidraw drawing. A sketchnote is written as a figure, `![[page.sketchnote|Name of the sketchnote]]` (the name becomes its caption, "Figure N : ..."), and it is printed in the preview, the PDF, the printing and the HTML page by its picture `page.sketchnote.svg` (or `page.sketchnote.png`), which the Sketchnote plugin writes next to the page (from its version 1.2.0) or which you export there. The insert-image button lists the sketchnotes of the vault with the images and the Excalidraw drawings. A sketchnote that has no picture yet is reported in the export report, with what to do.

Ajouté : les sketchnotes du plugin Sketchnote peuvent être placées dans une note et imprimées comme un dessin Excalidraw. Une sketchnote s'écrit comme une figure, `![[page.sketchnote|Nom de la sketchnote]]` (le nom devient sa légende, « Figure N : ... »), et elle est imprimée dans l'aperçu, le PDF, l'impression et la page HTML par son image `page.sketchnote.svg` (ou `page.sketchnote.png`), que le plugin Sketchnote écrit à côté de la page (à partir de sa version 1.2.0) ou que vous exportez là. Le bouton d'insertion d'image liste les sketchnotes du coffre avec les images et les dessins Excalidraw. Une sketchnote qui n'a pas encore d'image est signalée dans le compte rendu d'export, avec ce qu'il faut faire.

## 0.40.9

Fixed: the export report could say "Characters missing from the font, printed as ? in the PDF: (U+202F)" with a font added by the user. The narrow no-break space (U+202F) that French typography puts before ; ! and ?, the no-break space (U+00A0), the thin space (U+2009) and the figure space (U+2007) are not in many fonts. When a font lacks one of them, the PDF now draws its ordinary space in its place, narrower for the narrow and thin spaces, and the report no longer mentions it. The text copied from the PDF keeps the real character. A character that is really missing (a Chinese character in a Latin font, for example) is still reported.

Corrigé : le rapport d'export pouvait afficher « Caractères absents de la police, imprimés ? dans le PDF : (U+202F) » avec une police ajoutée par l'utilisateur. L'espace fine insécable (U+202F) que la typographie française place avant ; ! et ?, l'espace insécable (U+00A0), l'espace fine (U+2009) et l'espace tabulaire (U+2007) ne sont pas dans beaucoup de polices. Quand une police n'en a pas une, le PDF dessine maintenant son espace ordinaire à la place, plus étroite pour les espaces fines, et le rapport n'en parle plus. Le texte copié depuis le PDF garde le vrai caractère. Un caractère vraiment absent (un caractère chinois dans une police latine, par exemple) est toujours signalé.

## 0.40.8

Fixed: a table written in Markdown, copied or cut from another note or from a .md file, was pasted into one column with the bars of the rows left in the cells. It is now read as a table: with the cursor in a cell, Ctrl + V (or the entry "Paste from a spreadsheet" of the right-click menu) puts its cells in the columns of the table from the cell of the cursor, without the bars of the rows and without the separator row (| --- | --- |); a bar protected by a backslash stays in its cell, a short row is completed, and the name line (Tableau : ...) and the style comment copied with the table are left out. The table grows if it lacks rows or columns, as for cells copied from a spreadsheet, which still work as before.

Corrigé : un tableau écrit en Markdown, copié ou coupé dans une autre note ou dans un fichier .md, était collé dans une seule colonne avec les barres des lignes laissées dans les cellules. Il est maintenant lu comme un tableau : avec le curseur dans une cellule, Ctrl + V (ou l'entrée « Coller depuis un tableur » du clic droit) place ses cellules dans les colonnes du tableau à partir de la cellule du curseur, sans les barres des lignes et sans la ligne de séparation (| --- | --- |) ; une barre protégée par une barre oblique inverse reste dans sa cellule, une ligne courte est complétée, et la ligne du nom (Tableau : ...) et le commentaire de style copiés avec le tableau sont laissés de côté. Le tableau grandit s'il manque des lignes ou des colonnes, comme pour les cellules copiées d'un tableur, qui marchent toujours comme avant.

## 0.40.7

Fixed: a picture in the header could be cut when printing, because it started a few points from the top edge of the sheet, where a printer does not print. The header zone is now enlarged when a picture would start less than 7 mm from the top edge: the header moves down and the text of the page starts lower by the same amount, on every sheet (portrait, landscape, columns). The margins are never reduced, nothing changes for a header without a picture or with a small one, and a distance chosen in the header window is kept (only the room under the header is made).

Corrigé : une image de l'en-tête pouvait être coupée à l'impression, parce qu'elle commençait à quelques points du bord haut de la feuille, là où une imprimante n'imprime pas. La zone d'en-tête est maintenant agrandie quand une image commencerait à moins de 7 mm du bord haut : l'en-tête descend et le texte de la page commence plus bas de la même quantité, sur toutes les feuilles (portrait, paysage, colonnes). Les marges ne sont jamais réduites, rien ne change pour un en-tête sans image ou avec une petite image, et une distance choisie dans la fenêtre de l'en-tête est conservée (seule la place sous l'en-tête est faite).

## 0.40.6

Changed: the ground of the callouts is a little stronger (14 per cent of the colour of the type instead of 10) and the grey of the quote callout is darker, because a very light ground, the grey one above all, was drawn on the screen and in the PDF but not rendered by a printer. The ground of the black and white look with a grey ground is darker too. The bar and the other colours keep their hue.

Modifié : le fond des callouts est un peu plus soutenu (14 % de la couleur du type au lieu de 10) et le gris du callout de type citation est plus foncé, parce qu'un fond très clair, le gris surtout, était dessiné à l'écran et dans le PDF mais pas rendu par une imprimante. Le fond du aspect noir et blanc à fond gris est plus foncé lui aussi. La barre et les autres couleurs gardent leur teinte.

## 0.40.5

Fixed: when printing the preview, the ground and the bar of the callouts were not printed (only the title, the pictogram and the text came out). On the printed copy the page is no longer reduced, which made it lose its own drawing level, and the white of the sheet was drawn over the grounds of the callouts, which are drawn under the text. The page is now given its own drawing level again when it is printed. The cause was in the plugin, not in the printer or its options.

Corrigé : à l'impression de l'aperçu, le fond et la barre des callouts n'étaient pas imprimés (seuls le titre, le pictogramme et le texte sortaient). Sur la copie imprimée la page n'est plus réduite, ce qui lui faisait perdre son niveau de dessin propre, et le blanc de la feuille recouvrait les fonds des callouts, qui sont dessinés sous le texte. La page reçoit maintenant de nouveau son niveau de dessin propre quand elle est imprimée. La cause était dans le plugin, pas dans l'imprimante ni dans ses options.

## 0.40.4

Fixed: in the window "Modules and buttons", the small window of the question mark was drawn behind the window of the modules, so that a click on the question mark seemed to do nothing. It is now placed inside the window of the modules, above it.

Corrigé : dans la fenêtre « Modules et boutons », la petite fenêtre du point d'interrogation était dessinée derrière la fenêtre des modules, si bien qu'un clic sur le point d'interrogation semblait ne rien faire. Elle est maintenant placée dans la fenêtre des modules, au-dessus d'elle.

## 0.40.3

Changed: in the window "Modules and buttons", the description of each module is no longer written under its name. A question mark next to the name (for example Formulas (1.0.0)) shows it in a small window, which closes with the Escape key (the window of the modules stays open) or with a click outside of it. Under a module, only a problem is still written (a module that needs another one, or an error); the line "On." or "Off." is gone, the switch says it.

Modifié : dans la fenêtre « Modules et boutons », la description de chaque module n'est plus écrite sous son nom. Un point d'interrogation à côté du nom (par exemple Formules (1.0.0)) l'affiche dans une petite fenêtre, qui se ferme avec la touche Échap (la fenêtre des modules reste ouverte) ou par un clic à côté d'elle. Sous un module, seul un problème reste écrit (un module qui en demande un autre, ou une erreur) ; la ligne « Activé. » ou « Désactivé. » disparaît, l'interrupteur l'indique.

## 0.40.2

Changed: the callout editor is no longer a module. It was listed twice in the window "Modules and buttons" (once as the module Callouts, once as its button). The module is removed: the Callout editor is now a function that is always there, with its button at the end of the list "Buttons of the panel" (it can be hidden, moved and separated from the other buttons like them) and its command of the command palette, which work even when the button is hidden. Nothing changes in the window itself or in the way the callouts are written. The state of the former module Callouts in the saved settings is simply ignored.

Modifié : l'éditeur de callouts n'est plus un module. Il figurait deux fois dans la fenêtre « Modules et boutons » (une fois comme module Callouts, une fois comme bouton). Le module est supprimé : l'éditeur de callouts est maintenant une fonction toujours présente, avec son bouton en bas de la liste « Boutons du panneau » (on peut le masquer, le déplacer et le séparer des autres boutons comme eux) et sa commande de la palette, qui fonctionne même quand le bouton est masqué. Rien ne change dans la fenêtre elle-même ni dans la façon dont les callouts s'écrivent. L'état de l'ancien module Callouts dans les réglages enregistrés est simplement ignoré.

## 0.40.1

Added: the Callouts module (off by default, turned on with the bigorneau button of the panel) with a Callout editor button and command. A window creates or edits a callout: the type (the thirteen types of Obsidian with their pictogram and colour, or any type name, for example one made with the Callout Manager plugin), an optional title, the text, foldable or not (folded or open at first), and the look in the export (as the export setting says, in colour, in black and white, or in a free colour), with a live preview. The callout is written exactly as Obsidian and Callout Manager write it (`> [!tip]- Title` then the lines of the text with `> `), so it can also be typed by hand or created with Callout Manager. With the cursor in a callout, the button opens that callout to edit it and writes it back in place; elsewhere it inserts a new one, and the selected text, if any, becomes its content. The button can be hidden in the settings of the buttons.

Ajouté : le module Callouts (désactivé par défaut, activé avec le bouton bigorneau du panneau) avec un bouton et une commande Éditeur de callouts. Une fenêtre crée ou modifie un callout : le type (les treize types d'Obsidian avec leur pictogramme et leur couleur, ou un nom de type quelconque, par exemple créé avec l'extension Callout Manager), un titre facultatif, le texte, repliable ou non (replié ou déplié au départ) et l'aspect à l'export (selon le réglage de l'export, en couleur, en noir et blanc ou dans une couleur libre), avec un aperçu en direct. Le callout s'écrit exactement comme Obsidian et Callout Manager l'écrivent (`> [!tip]- Titre` puis les lignes du texte avec `> `) : on peut donc aussi le saisir à la main ou le créer avec Callout Manager. Avec le curseur dans un callout, le bouton ouvre ce callout pour le modifier et le réécrit à sa place ; ailleurs, il en insère un nouveau, et le texte sélectionné, s'il y en a un, devient son contenu. Le bouton peut être masqué dans les réglages des boutons.

## 0.40.0

Added: black and white callouts. A new setting "Callouts" in the chapter "PDF export" of the settings chooses the look of all the callouts in the PDF, the preview, the printing and the HTML page: in colour (as before), or in black and white with a black bar and a light grey ground, with a black frame and an empty inside, or with a black bar alone (the pictogram still tells the type). A callout can also ask for its own look with a line of comment written under its first line, which Obsidian does not show: `> %% callout: bw %%` (black and white, in the look of the setting, or the grey one when the setting is in colour), `> %% callout: color %%` (in colour whatever the setting) or `> %% callout: #336699 %%` (in colour, with this colour); the line is never printed. Also added: a help article on callouts, and the README (in English and in French) now describes the charts and the callouts and counts the three modules. The window and the button that create callouts come in the next version.

Ajouté : les callouts en noir et blanc. Un nouveau réglage « Callouts » du chapitre « Export PDF » des réglages choisit l'aspect de tous les callouts dans le PDF, l'aperçu, l'impression et la page HTML : en couleur (comme avant), ou en noir et blanc avec un filet noir et un fond gris clair, avec un cadre noir et un intérieur non rempli, ou avec un filet noir seul (le pictogramme indique toujours le type). Un callout peut aussi demander son propre aspect par une ligne de commentaire écrite sous sa première ligne, que Obsidian ne montre pas : `> %% callout: bw %%` (noir et blanc, dans l'aspect du réglage, ou en gris quand le réglage est en couleur), `> %% callout: color %%` (en couleur quel que soit le réglage) ou `> %% callout: #336699 %%` (en couleur, avec cette couleur) ; la ligne n'est jamais imprimée. Ajoutés aussi : un article d'aide sur les callouts, et le README (en anglais et en français) décrit maintenant les graphiques et les callouts et compte les trois modules. La fenêtre et le bouton qui créent des callouts viendront dans la version suivante.

## 0.39.2

Added: each type of callout has its small pictogram, drawn by the plugin, in front of its title in the PDF, the preview, the printing and the HTML export (a pencil for a note, a flame for a tip, a triangle for a warning, a lightning for a danger, and so on, in the colour of the title). Fixed: in the preview, the bottom of the text of a callout was cut off (the ground of the next line covered it) because a line with air above it was shorter than in the PDF; the lines now have the same height in the preview and in the PDF, which also puts the lines that follow a framed heading back at their place. The ground of a callout is now drawn under all the text of the page, without thin lines between two lines.

Ajouté : chaque type de callout a son petit pictogramme, dessiné par le plugin, devant son titre dans le PDF, l'aperçu, l'impression et l'export HTML (un crayon pour une note, une flamme pour une astuce, un triangle pour un avertissement, un éclair pour un danger, etc., dans la couleur du titre). Corrigé : dans l'aperçu, le bas de l'écriture d'un callout était coupé (le fond de la ligne suivante la recouvrait) parce qu'une ligne avec de l'air au-dessus était plus courte que dans le PDF ; les lignes ont maintenant la même hauteur dans l'aperçu et dans le PDF, ce qui remet aussi à leur place les lignes qui suivent un titre encadré. Le fond d'un callout est maintenant dessiné sous tout le texte de la page, sans fines lignes entre deux lignes.

## 0.39.1

Fixed: when printing the preview, the pictures could come out white: a drawing of Excalidraw, a chart or any other picture that was not yet loaded when the print window took its picture of the pages. The pictures of the pages are now loaded and decoded before the print window opens (with a limit of fifteen seconds, so that a picture that cannot be read never blocks the printing). Formulas are drawn as vector paths inside the pages and were not concerned.

Corrigé : à l'impression de l'aperçu, les images pouvaient sortir en blanc : un dessin Excalidraw, un graphique ou toute autre image qui n'était pas encore chargée quand la fenêtre d'impression a pris sa photo des pages. Les images des pages sont maintenant chargées et décodées avant l'ouverture de la fenêtre d'impression (avec une limite de quinze secondes, pour qu'une image illisible ne bloque jamais l'impression). Les formules sont dessinées en tracés vectoriels dans les pages et n'étaient pas concernées.

## 0.39.0

Added: the callouts of Obsidian (a quote that starts with [!type] and a title, written by hand or with the Callout Manager plugin) are now printed in the PDF, in the preview, when printing and in the HTML export. A callout is a box with a bar and a light ground in the colour of its type (note, abstract, info, todo, tip, success, question, warning, failure, danger, bug, example, quote and their aliases such as hint, caution, error or cite), a title in bold and its content: paragraphs with their formatting, lists, quotes, code and callouts inside callouts. A title can be left out (the type is then the title, as in Obsidian). A type that is not known is printed like a note. A folded callout is printed open. A picture, a media, a table or a display formula inside a callout is printed as text and the export report says so; these come in a later version, as do the small pictograms of the types.

Ajouté : les callouts d'Obsidian (une citation qui commence par [!type] et un titre, écrite à la main ou avec l'extension Callout Manager) sont maintenant imprimés dans le PDF, dans l'aperçu, à l'impression et dans l'export HTML. Un callout est un cadre avec une barre et un fond clair de la couleur de son type (note, abstract, info, todo, tip, success, question, warning, failure, danger, bug, example, quote et leurs alias comme hint, caution, error ou cite), un titre en gras et son contenu : paragraphes avec leur mise en forme, listes, citations, code et callouts dans des callouts. Le titre peut être omis (le type sert alors de titre, comme dans Obsidian). Un type inconnu est imprimé comme une note. Un callout replié est imprimé déplié. Une image, un média, un tableau ou une formule en bloc dans un callout est imprimé comme du texte et le compte rendu d'export le signale ; cela viendra dans une version suivante, de même que les petits pictogrammes des types.

## 0.38.2

Changed: a chart in the note now behaves like a picture. A click selects it: eight small squares appear on its border (the four corners resize the width and the height, the middle of each side resizes only one of them) with a small bar at the top right holding a magnifier and the code button. The magnifier shows the chart enlarged over the note (a click or the Escape key closes it). A double click still opens the chart editor.

Modifié : un graphique dans la note se comporte maintenant comme une image. Un clic le sélectionne : huit petits carrés apparaissent sur son bord (les quatre coins changent la largeur et la hauteur, le milieu de chaque côté change seulement l'une des deux) avec une petite barre en haut à droite qui contient une loupe et le bouton du code. La loupe affiche le graphique agrandi par-dessus la note (un clic ou la touche Échap le ferme). Un double clic ouvre toujours l'éditeur de graphiques.

## 0.38.1

Fixed: the resize handles of a chart were drawn half outside of the drawing and cut by the note. They are now drawn inside the corners of the drawing.

Corrigé : les poignées de redimensionnement d'un graphique étaient dessinées à moitié hors du dessin et coupées par la note. Elles sont maintenant dessinées à l'intérieur des coins du dessin.

## 0.38.0

Added: charts can now be resized in the note by dragging the handle at each corner of the drawing (shown when the pointer is over the chart): the drawing becomes wider or taller and the text keeps its size. The size is written in the block (width and height, in pixels) and is also used by the export; two fields of the editor give it too. Added: a unit written after the numbers shown (for example € or %) and a number of decimals (automatic, or from 0 to 4). Added: threshold or mean lines for the charts drawn on axes (bars, lines, areas, scatter): a line at a given value or at the mean of the data, with an optional name, written one per line in the editor. Blocks written by earlier versions are drawn as before.

Ajouté : les graphiques se redimensionnent maintenant dans la note en tirant la poignée de chaque coin du dessin (visible quand le pointeur est sur le graphique) : le dessin devient plus large ou plus haut et l'écriture garde sa taille. La taille est écrite dans le bloc (width et height, en pixels) et sert aussi à l'export ; deux champs de l'éditeur la donnent également. Ajouté : une unité écrite après les nombres affichés (par exemple € ou %) et un nombre de décimales (automatique, ou de 0 à 4). Ajouté : des lignes de seuil ou de moyenne pour les graphiques tracés sur des axes (barres, courbes, aires, nuage de points) : une ligne à une valeur donnée ou à la moyenne des données, avec un nom facultatif, écrites une par ligne dans l'éditeur. Les blocs écrits par les versions précédentes sont dessinés comme avant.

## 0.37.0

Added: four new types of charts in the chart editor, which now chooses the type in a menu: areas (filled surfaces, stacked or not), donut (a pie with a hole where the total is written), scatter (the first column of the table gives the X values, each series gives the Y values, points of different shapes in the black and white style) and radar (spider web: each category is an axis, each series a polygon, three categories at least). They use the colour styles, the values shown, the legend places and the export like the other types. The editor shows only the options that mean something for the chosen type.

Ajouté : quatre nouveaux types de graphiques dans l'éditeur de graphiques, dont le type se choisit maintenant dans un menu : aires (surfaces remplies, empilées ou non), anneau (un graphique en secteurs avec un trou où s'écrit le total), nuage de points (la première colonne du tableau donne les valeurs X, chaque série donne les valeurs Y, des points de formes différentes dans le style noir et blanc) et radar (toile d'araignée : chaque catégorie est un axe, chaque série un polygone, trois catégories au moins). Ils utilisent les styles de couleurs, les valeurs affichées, les places de la légende et l'export comme les autres types. L'éditeur ne montre que les options qui ont un sens pour le type choisi.

## 0.36.2

Changed: in the chart editor, a box "My table has headers" (as in Excel) replaces the automatic guess of version 0.36.1, for pasted cells and for imported files. Checked (the default): the first row gives the names of the series. Unchecked: the first row is data and the series have no name. The choice is written in the block of a chart linked to a file (header: false) and used again by the Update button.

Modifié : dans l'éditeur de graphiques, une case « Mon tableau comporte des en-têtes » (comme dans Excel) remplace la détection automatique de la version 0.36.1, pour les cellules collées et pour les fichiers importés. Cochée (par défaut) : la première ligne donne les noms des séries. Décochée : la première ligne est une ligne de données et les séries n'ont pas de nom. Le choix est écrit dans le bloc d'un graphique lié à un fichier (header: false) et repris par le bouton Actualiser.

## 0.36.1

Fixed: in the chart editor, when cells are pasted or a file is imported, the first row was always taken as the names of the series, so a first row of data was lost (for example the line Monday when the pasted cells had no row of names). The first row is now taken as data when it holds numbers, and as names of the series otherwise. A box under the pasted cells, set by itself from the text, lets you correct this choice. The series without a name are named 1, 2... in the legend.

Corrigé : dans l'éditeur de graphiques, quand on colle des cellules ou qu'on importe un fichier, la première ligne était toujours prise pour les noms des séries, si bien qu'une première ligne de données était perdue (par exemple la ligne Lundi quand les cellules collées n'avaient pas de ligne de noms). La première ligne est maintenant prise pour des données quand elle contient des nombres, et pour les noms des séries sinon. Une case sous les cellules collées, réglée toute seule d'après le texte, permet de corriger ce choix. Les séries sans nom s'appellent 1, 2... dans la légende.

## 0.36.0

Added: in the chart editor, the numbers can be imported from a spreadsheet file: CSV (UTF-8 or the Windows encoding of Excel, separators ; , or tab), Excel xlsx and LibreOffice ods, chosen in the vault or on the computer. The first row gives the names of the series and the first column the categories. For a file with several sheets, the sheet is chosen; a range (for example A1:D10) can limit the part read, and rows and columns can be swapped. The numbers are copied into the chart; for a file of the vault, the chart remembers the file (path, sheet, range) in its block and the Update button reads it again. Old xls files are not read (save them as xlsx or CSV). The files are read by code written for the plugin (the zip reader of the fonts is reused): no new library. Also added: a double click on a chart drawn in the note opens the chart editor.

Ajouté : dans l'éditeur de graphiques, les nombres peuvent être importés d'un fichier de tableur : CSV (UTF-8 ou codage Windows d'Excel, séparateurs ; , ou tabulation), Excel xlsx et LibreOffice ods, choisis dans le coffre ou sur l'ordinateur. La première ligne donne les noms des séries et la première colonne les catégories. Pour un fichier à plusieurs feuilles, on choisit la feuille ; une plage (par exemple A1:D10) peut limiter la partie lue, et les lignes et les colonnes peuvent être inversées. Les nombres sont copiés dans le graphique ; pour un fichier du coffre, le graphique retient le fichier (chemin, feuille, plage) dans son bloc et le bouton Actualiser le relit. Les anciens fichiers xls ne sont pas lus (à enregistrer en xlsx ou en CSV). Les fichiers sont lus par du code écrit pour le plugin (le lecteur de zip des polices est réutilisé) : aucune nouvelle bibliothèque. Ajouté aussi : un double clic sur un graphique dessiné dans la note ouvre l'éditeur de graphiques.

## 0.35.1

Fixed: in the Charts module, the icon of the edit button, at the top right of a chart drawn in the note, was enlarged to the whole chart (a big grey logo in the middle); it is back to its normal size.

Added: the chart editor has a menu of colour styles (default, acid, pastel, shades of blue, of red and of green, black and white with greys and hatching, also used for the lines in dashes and in the legend); choosing a style gives its colours back to every series or slice, and a colour can still be changed one by one with its round button. A menu chooses the values shown (none, data, percentages, data and percentages; the percentage is the share of the total of the slice or of the category). A menu places the legend above, below, at the left, at the right, or removes it. The table of numbers is tidier: the colour, the name and the value are aligned, each cell shows a grey hint (name of the slice, data) that disappears when it is filled, a plus sign adds a slice (or a category, or a series), and the name of the series is no longer asked for a pie chart. The button Default colours is removed.

Corrigé : dans le module Graphiques, l'icône du bouton de modification, en haut à droite d'un graphique dessiné dans la note, était agrandie à la taille du graphique (un gros logo gris au milieu) ; elle a retrouvé sa taille normale.

Ajouté : l'éditeur de graphiques propose un menu de styles de couleurs (défaut, acide, pastel, camaïeux de bleus, de rouges et de verts, noir et blanc avec des gris et des hachures, repris pour les courbes en pointillés et dans la légende) ; choisir un style redonne ses couleurs à chaque série ou part, et une couleur peut toujours être changée une à une avec son rond de couleur. Un menu choisit les valeurs affichées (aucune, données, pourcentages, données et pourcentages ; le pourcentage est la part du total du graphique en secteurs ou de la catégorie). Un menu place la légende dessus, dessous, à gauche, à droite, ou la retire. Le tableau de nombres est mieux rangé : la couleur, le nom et la valeur sont alignés, chaque cellule montre une indication grisée (nom du secteur, donnée) qui disparaît quand on la remplit, un signe plus ajoute un secteur (ou une catégorie, ou une série), et le nom de la série n'est plus demandé pour un graphique en secteurs. Le bouton Couleurs par défaut est retiré.

## 0.35.0

Added: a Charts module (off by default, turned on in the Modules window of the bigorneau button). It adds a Chart editor button, with its own icon, that works like the formula editor. The window offers three types of chart (bars, lines, pie), a title that becomes the caption of the figure, a table of numbers to type or to paste from a spreadsheet (Excel, LibreOffice, CSV), the style (colour of each series or slice, values shown, legend, grid, titles of the axes, horizontal and stacked bars) and a live preview. The chart is written in the note as a block named bigorneau-chart and drawn in live preview and in reading mode; the PDF and HTML export draw it too, as a figure with its title as caption. To change a chart, put the cursor in it and click the Chart editor button, or click the chart icon at the top right of the drawing. The charts are drawn by a generator written for the plugin (no new library).

Fixed: the bigorneau button of the panel no longer offers to resize and zoom its picture when it is hovered: it is only clickable.

Ajouté : un module Graphiques (désactivé par défaut, à activer dans la fenêtre Modules du bouton bigorneau). Il ajoute un bouton Éditeur de graphiques, avec sa propre icône, qui fonctionne comme l'éditeur de formules. La fenêtre propose trois types de graphique (barres, courbes, secteurs), un titre qui devient la légende de la figure, un tableau de nombres à saisir ou à coller depuis un tableur (Excel, LibreOffice, CSV), le style (couleur de chaque série ou de chaque part, valeurs affichées, légende, grille, titres des axes, barres horizontales et empilées) et un aperçu en direct. Le graphique est écrit dans la note sous la forme d'un bloc nommé bigorneau-chart et dessiné dans l'aperçu en direct et en lecture ; l'export PDF et HTML le dessinent aussi, comme une figure dont le titre est la légende. Pour modifier un graphique, placez le curseur dedans puis cliquez sur le bouton Éditeur de graphiques, ou cliquez sur l'icône de graphique en haut à droite du dessin. Les graphiques sont dessinés par un générateur écrit pour le plugin (aucune nouvelle bibliothèque).

Corrigé : le bouton bigorneau du panneau ne propose plus de redimensionner et de zoomer son image au survol : il est seulement cliquable.

## 0.34.2

Fixed: a click on the title of the map now really brings the note back to its very top, with its properties, in the mode that shows all the chapters. The scroll of the editor is set to the top directly, and set again a moment later because the live preview measures its blocks late.

Corrigé : un clic sur le titre de la carte ramène maintenant vraiment la note tout en haut, avec ses propriétés, dans le mode qui affiche tous les chapitres. Le défilement de l'éditeur est remis directement en haut, puis une seconde fois un instant plus tard car l'aperçu en direct mesure ses blocs avec retard.

## 0.34.1

Fixed: when the note is shown in live preview or in reading mode, a click on the title of the map now brings the note back to its very top, with its properties, as it already did in the mode that shows only the active chapter. Before, the note stayed where it was (for example on the first title).

Corrigé : quand la note est affichée en aperçu en direct ou en mode lecture, un clic sur le titre de la carte ramène maintenant la note tout en haut, avec ses propriétés, comme c'était déjà le cas dans le mode qui n'affiche que le chapitre actif. Avant, la note restait là où elle était (par exemple sur le premier titre).

## 0.34.0

Added: floating topics can now be reorganised with the mouse. A sub-title of a floating topic is dragged out of its topic to become a floating topic of its own, placed where it is dropped, with its sub-titles and at the same level as the other floating topics. A floating topic dragged onto a title of another floating topic (the title gets a dotted outline) becomes its last sub-title, and its levels adapt. While a sub-title or a topic is dragged, its sub-titles and the lines that join them follow the pointer.

Ajouté : les sujets flottants se réorganisent maintenant à la souris. Un sous-titre d'un sujet flottant se glisse hors de son sujet pour devenir un sujet flottant à lui, placé là où on le dépose, avec ses sous-titres et au même niveau que les autres sujets flottants. Un sujet flottant glissé sur un titre d'un autre sujet flottant (le titre s'entoure de pointillés) devient son dernier sous-titre, et ses niveaux s'adaptent. Pendant le glisser d'un sous-titre ou d'un sujet, ses sous-titres et les traits qui les relient suivent le pointeur.

## 0.32.7

Fixed: a click on the title of the map (the name of the note) now shows the top of the note, with its properties, even when only the active chapter is shown. The cursor goes to the first line of the note instead of a hidden comment line, which used to push it into the first title and select it. When the note has text of its own under its title, the cursor still goes to the end of that text.

Corrigé : un clic sur le titre de la carte (le nom de la note) montre maintenant le haut de la note, avec ses propriétés, même quand seul le chapitre actif est affiché. Le curseur va à la première ligne de la note au lieu d'une ligne de commentaire masquée, qui le poussait dans le premier titre et le sélectionnait. Quand la note a du texte propre sous son titre, le curseur va toujours à la fin de ce texte.

## 0.32.6

Fixed: when the plugin is in English, the exported document (PDF and HTML) now speaks English too: "Contents" instead of "Table des matières", "(untitled)" for a heading without title, and "[Figure: name]" with an English colon. Before, the language of the document was French unless the note had a lang property. Now, without a lang property, the document takes the language of the plugin; a lang property (for example lang: fr) still has priority.

Corrigé : quand le plugin est en anglais, le document exporté (PDF et HTML) parle aussi anglais : « Contents » au lieu de « Table des matières », « (untitled) » pour un titre sans texte, et « [Figure: nom] » avec les deux-points à l'anglaise. Avant, la langue du document était le français tant que la note n'avait pas de propriété lang. Maintenant, sans propriété lang, le document prend la langue du plugin ; une propriété lang (par exemple lang: fr) garde la priorité.

## 0.32.5

Changed: the lines that link to another note or to a heading, such as [[test1]], are now also read when they are grouped at the end of the text of a title, after its last paragraph (before, only the lines right under the title were read). They give the same boxes on the left of the map and the same arrows, and they can be reordered among themselves. A link line in the middle of a paragraph is still plain text. Added: a title of the main branch can be taken out of it with a right click then "Detach as a floating topic": it becomes a floating topic placed at its own height, to the right of the whole map, with its sub-titles (dragging a title well outside the structure still does the same, and the distance needed is shorter: 40 pixels beyond the map instead of 70).

Modifié : les lignes qui renvoient à une autre note ou à un titre, comme [[test1]], sont maintenant aussi lues quand elles sont groupées à la fin du texte d'un titre, après son dernier paragraphe (avant, seules les lignes placées juste sous le titre étaient lues). Elles donnent les mêmes cases à gauche de la carte et les mêmes flèches, et peuvent être réordonnées entre elles. Une ligne de lien au milieu d'un paragraphe reste du simple texte. Ajouté : un titre de la branche principale peut en être retiré par un clic droit puis « Détacher en sujet flottant » : il devient un sujet flottant placé à sa hauteur, à droite de toute la carte, avec ses sous-titres (glisser un titre bien à l'extérieur de la structure fait toujours la même chose, avec une distance plus courte : 40 pixels au-delà de la carte au lieu de 70).

## 0.32.4

Fixed: in a floating topic, a click in the text of its last sub-title (when the file ends with an empty line) no longer sends the cursor to the last title of the main branch. The empty last line of the file now belongs to the last floating topic. Also fixed: a click on a mark of a title that holds several links (globe, links to other notes, arrows) now opens the list of links and keeps it open, so a link can be chosen with a second click; before, the list showed only while the mouse button was held down. A click outside the list or the Escape key closes it.

Corrigé : dans un sujet flottant, un clic dans le texte de son dernier sous-titre (quand le fichier finit par une ligne vide) n'envoie plus le curseur dans le dernier titre de la branche principale. La dernière ligne vide du fichier appartient maintenant au dernier sujet flottant. Corrigé aussi : un clic sur le repère d'un titre qui porte plusieurs liens (mappemonde, liens vers d'autres notes, flèches) ouvre maintenant la liste des liens et la garde ouverte, ce qui permet de choisir un lien par un second clic ; avant, la liste ne restait affichée que tant que le bouton de la souris était maintenu. Un clic en dehors de la liste ou la touche Échap la ferme.

## 0.32.3

Fixed: when a floating topic is dragged, the lines that join it to its sub-titles are now drawn and move with the copies, so the whole group looks the same as on the map while it is placed. Also fixed: clicking in the text of a sub-title of a floating topic no longer sends the cursor to the last chapter of the note. The zone of the floating topics stayed hidden in the note when the option that hides the inactive chapters was off, so the cursor was pushed out of it.

Corrigé : quand on glisse un sujet flottant, les traits qui le relient à ses sous-titres sont maintenant dessinés et se déplacent avec les copies, de sorte que tout le groupe garde son aspect de la carte pendant qu'on le place. Corrigé aussi : un clic dans le texte d'un sous-titre d'un sujet flottant n'envoie plus le curseur dans le dernier chapitre de la note. La zone des sujets flottants restait masquée dans la note quand l'option qui masque les chapitres inactifs était coupée, et le curseur en était chassé.

## 0.32.2

Fixed: the boxes of the linked notes, at the left of the map, are now centred on the title that holds the links (before, the first one was level with the title and the others below it). When two titles that follow each other have links, the boxes of the lower one are pushed down so that two boxes never lie on each other, whatever the number of links. The boxes are also a little flatter: less space above and below their text. The arrows keep following the boxes. Also fixed: when a floating topic is dragged, its sub-titles are now shown moving with it until the button is released, so the whole group can be placed by sight (before, only the main title moved on screen). The current position of the group fades while it is dragged, so the new place can be compared with the old one.

Corrigé : les cases des notes liées, à gauche de la carte, sont maintenant centrées sur le titre qui porte les liens (avant, la première était à la hauteur du titre et les autres en dessous). Quand deux titres qui se suivent ont des liens, les cases du titre du dessous sont décalées vers le bas pour que deux cases ne se superposent jamais, quel que soit le nombre de liens. Les cases sont aussi un peu plus plates : moins d'espace au-dessus et au-dessous de leur texte. Les flèches suivent toujours les cases. Corrigé aussi : quand on glisse un sujet flottant, ses sous-titres sont maintenant visibles et se déplacent avec lui jusqu'au relâchement du bouton, ce qui permet de placer tout l'ensemble à vue (avant, seul le titre principal bougeait à l'écran). La position actuelle du groupe s'estompe pendant le glisser, pour comparer la nouvelle place à l'ancienne.

## 0.32.1

Changed: in the "Fonts and headings" window, the list and the button "Apply this font everywhere" are replaced by one grey button, "Apply a font everywhere", with a small arrow: a click opens the list of fonts (the original font first), and the chosen font is applied at once to the body, the title, the headings, the captions, the footnotes and the header and footer, with a single redraw. In the window of a heading, a tag that is chosen now shows a small cross, and its tooltip says that a click takes it off the heading (the tag itself is kept in the list).

Modifié : dans la fenêtre « Polices et titres », la liste et le bouton « Appliquer cette police partout » sont remplacés par un seul bouton gris, « Appliquer une police partout », avec une petite flèche : un clic ouvre la liste des polices (la police d'origine en premier), et la police choisie est appliquée aussitôt au corps de texte, au titre, aux titres, aux légendes, aux notes de bas de page, à l'en-tête et au pied de page, avec un seul redessin. Dans la fenêtre d'un titre, une étiquette choisie montre maintenant une petite croix, et son infobulle indique qu'un clic la retire du titre (l'étiquette elle-même reste dans la liste).

## 0.32.0

Changed: the settings screen now uses the settings interface of Obsidian 1.13. It needs Obsidian 1.13.0 or later: the minimum version of the plugin goes from 1.7.2 to 1.13.0, and users of an older Obsidian keep version 0.31.3. The 12 chapters are no longer folding sections but pages: the screen lists them as the native settings of Obsidian do, a click opens a page with a back arrow. The settings are found by the search of Obsidian (the field at the top of the settings window): switches, lists and sliders are declared with the controls of Obsidian, the others (colours, icons, keys, bullets, profiles, list of the panel buttons, fonts of the vault) keep their own drawing inside the page. In the Export PDF chapter the sections are groups, and the fonts of the vault have their own page. The Profiles chapter and the list of the panel buttons also have their page. Nothing else changes: every setting keeps its name, its place in the saved settings and its effect.

Modifié : l'écran des réglages utilise maintenant l'interface de réglages d'Obsidian 1.13. Il demande Obsidian 1.13.0 ou plus : la version minimale du plugin passe de 1.7.2 à 1.13.0, et les utilisateurs d'un Obsidian plus ancien gardent la version 0.31.3. Les 12 chapitres ne sont plus des sections repliables mais des pages : l'écran les liste comme les réglages natifs d'Obsidian, un clic ouvre une page avec une flèche de retour. Les réglages sont retrouvés par la recherche d'Obsidian (le champ en haut de la fenêtre des réglages) : les interrupteurs, listes et curseurs sont déclarés avec les contrôles d'Obsidian, les autres (couleurs, icônes, touches, puces, profils, liste des boutons du panneau, polices du coffre) gardent leur propre dessin dans la page. Dans le chapitre Export PDF les sections sont des groupes, et les polices du coffre ont leur page. Le chapitre Profils et la liste des boutons du panneau ont aussi leur page. Rien d'autre ne change : chaque réglage garde son nom, sa place dans les réglages enregistrés et son effet.

## 0.31.3

Fixed: two warnings of the checks of the Obsidian community directory. The cast that gave the browser set of fonts the methods add and delete is replaced by a declaration of those methods (file `src/font-face-set.d.ts`), and the two `!important` of the padding of the map view and of the export preview are replaced by a more precise selector. The other warnings and recommendations stay: they come from functions of the plugin (pictures, fonts and folders of the vault, copy and paste of tables, shapes of the map, printing, Zen mode). Nothing changes for the user.

Corrigé : deux avertissements des contrôles du répertoire communautaire d'Obsidian. Le cast qui donnait à l'ensemble des polices du navigateur les méthodes add et delete est remplacé par une déclaration de ces méthodes (fichier `src/font-face-set.d.ts`), et les deux `!important` de la marge de la vue carte et de l'aperçu d'export sont remplacés par un sélecteur plus précis. Les autres avertissements et recommandations restent : ils viennent de fonctions du plugin (images, polices et dossiers du coffre, copier et coller de tableaux, formes de la carte, impression, mode Zen). Rien ne change pour l'utilisateur.

## 0.31.2

Fixed: three points that the checks of the Obsidian community directory (the ESLint plugin of Obsidian) report in the code added since version 0.28.2. A non-breaking space written as a character in two lines of the HTML export is now written as an escape, an untyped empty list of formulas in the HTML export is typed, and the canvas that reduces a picture is created with `createEl`. Nothing changes for the user.

Corrigé : trois points que signalent les contrôles du répertoire communautaire d'Obsidian (le plugin ESLint d'Obsidian) dans le code ajouté depuis la version 0.28.2. Une espace insécable écrite comme caractère dans deux lignes de l'export HTML est maintenant écrite comme séquence d'échappement, la liste vide non typée des formules de l'export HTML est typée, et le canevas qui réduit une image est créé avec `createEl`. Rien ne change pour l'utilisateur.

## 0.31.1

Fixed: in the "Hide inactive chapters" mode, the cursor can no longer leave the active chapter by accident. A click in the empty space under the text of the chapter used to put the cursor at the very end of the note, in a hidden chapter (often the conclusion), and the map then switched to that chapter. Now the cursor goes to the end of the active chapter. The arrow keys, Ctrl + End, Ctrl + Home, Page Down and a drag of the mouse also stop at the edge of the active chapter. To change chapter on purpose, use the map (Ctrl + Shift + Enter, the arrow keys, then Ctrl + Shift + Enter to come back) or the keys that move between chapters. The simple grey mode, where the other chapters stay visible, is not changed. The editor of a fixed note, which shows only one chapter, follows the same rule.

Corrigé : dans le mode « Masquer les chapitres inactifs », le curseur ne peut plus quitter le chapitre actif par erreur. Un clic dans le vide sous le texte du chapitre plaçait le curseur tout à la fin de la note, dans un chapitre masqué (souvent la conclusion), et la carte passait alors sur ce chapitre. Le curseur va maintenant à la fin du chapitre actif. Les flèches, Ctrl + Fin, Ctrl + Début, Page suivante et un glissement de la souris s'arrêtent aussi au bord du chapitre actif. Pour changer de chapitre volontairement, passez par la carte (Ctrl + Maj + Entrée, les flèches, puis Ctrl + Maj + Entrée pour revenir) ou par les touches de navigation entre chapitres. Le simple mode gris, où les autres chapitres restent visibles, n'est pas modifié. L'éditeur d'une note fixe, qui ne montre qu'un chapitre, suit la même règle.

## 0.31.0

Added: a second form of the HTML export, a folder with separate media. In the HTML tab of the Export window, the "Form of the export" choice offers "One file" (as before) or "Folder with separate media". The folder holds index.html (the text, the style and the reader), the original pictures without any reduction in the folder medias, the fonts in polices and the panorama viewer in lib. The page loads faster and each picture is a real file. When the folder is made again, the folders medias, polices and lib of the previous export are replaced (moved to the trash according to the settings of Obsidian) and nothing else in the folder is touched. A 360 degree panorama turns only from a website (for example GitHub Pages): a browser refuses to read the picture file when the page is opened from a file of the computer, so the panorama then shows as an ordinary picture with a note that says why. The choice of the form is remembered. The embedded video frame no longer repeats the fullscreen attribute, which made the browser warn.

Ajouté : une deuxième forme de l'export HTML, un dossier avec médias séparés. Dans l'onglet HTML de la fenêtre Export, le choix « Forme de l'export » propose « Fichier unique » (comme avant) ou « Dossier avec médias séparés ». Le dossier contient index.html (le texte, le style et le lecteur), les images d'origine sans aucune réduction dans le dossier medias, les polices dans polices et la visionneuse des panoramas dans lib. La page se charge plus vite et chaque image est un vrai fichier. Quand le dossier est refait, les dossiers medias, polices et lib de l'export précédent sont remplacés (mis à la corbeille selon les réglages d'Obsidian) et rien d'autre dans le dossier n'est touché. Un panorama à 360 degrés ne tourne que depuis un site web (par exemple GitHub Pages) : un navigateur refuse de lire le fichier image quand la page est ouverte depuis un fichier de l'ordinateur, le panorama s'affiche alors comme une image ordinaire avec une note qui explique pourquoi. Le choix de la forme est mémorisé. Le cadre de la vidéo intégrée ne répète plus l'attribut de plein écran, ce qui faisait avertir le navigateur.

## 0.30.3

Fixed: the language of the plugin no longer falls back to English when Obsidian is in French. The language of Obsidian is now read from several places (the local storage, the date library of the application, the page and the browser) instead of one that some versions of Obsidian do not write.

Changed: the settings of the Print tab (pages, paper, orientation, colour, printer, copies, double-sided) and the direct sending to a printer, added in 0.30.0 and 0.30.1, are removed. A click on the Print tab now closes the Export window and opens the print window of the system with the pages of the preview, as it did before 0.30.0. That window offers the printer, the pages, the paper, the orientation, the colour and the double-sided printing, and works the same on Windows, macOS and Linux. The plugin no longer reaches the printing of the application window, and the test that forbade it is back.

Corrigé : la langue du plugin ne repasse plus en anglais quand Obsidian est en français. La langue d'Obsidian est maintenant lue à plusieurs endroits (le stockage local, la bibliothèque de dates de l'application, la page et le navigateur) et non plus à un seul, que certaines versions d'Obsidian n'écrivent pas.

Modifié : les réglages de l'onglet Impression (pages, papier, orientation, couleur, imprimante, copies, recto verso) et l'envoi direct vers une imprimante, ajoutés en 0.30.0 et 0.30.1, sont retirés. Un clic sur l'onglet Impression ferme maintenant la fenêtre Export et ouvre la boîte d'impression du système avec les pages de l'aperçu, comme avant la 0.30.0. Cette boîte propose l'imprimante, les pages, le papier, l'orientation, la couleur et le recto verso, et fonctionne de la même façon sous Windows, macOS et Linux. Le plugin n'atteint plus l'impression de la fenêtre de l'application, et le test qui l'interdisait est rétabli.

## 0.30.1

Fixed: printing to a printer chosen in the Print tab works when the pages do not all have the same sheet size (a landscape page among portrait pages): the pages are sent in several jobs, one for each run of consecutive pages that have the same sheet size, in the order of the document. When the printing to a chosen printer fails, Bigorneau no longer opens the print window of the system: it shows the reason in a message that stays until it is closed. A message tells that the work is on its way, because a printer can take a minute to answer. The print window of the system opens only when "System print box" is chosen or when direct printing does not exist on the system. With double-sided printing, each job starts on a new sheet.

Corrigé : l'impression vers une imprimante choisie dans l'onglet Impression fonctionne quand les pages n'ont pas toutes la même taille de feuille (une page en paysage parmi des pages en portrait) : les pages partent en plusieurs travaux, un par suite de pages consécutives de même taille de feuille, dans l'ordre du document. Quand l'impression vers l'imprimante choisie échoue, Bigorneau n'ouvre plus la boîte d'impression du système : il affiche la raison dans un message qui reste jusqu'à sa fermeture. Un message indique que le travail est en route, car une imprimante peut mettre une minute à répondre. La boîte d'impression du système ne s'ouvre que si « Boîte d'impression du système » est choisie ou si l'impression directe n'existe pas sur le système. En recto verso, chaque travail commence sur une nouvelle feuille.

## 0.30.0

Added: the Print tab of the Export window now has its own settings. Pages to print: all of them, or a list such as 2-5, 8 or 3- (from page 3 to the end). Paper: the size of the note, A4, A3, A5 or Letter; the pages are reduced and centred to fit the sheet without being cut. Orientation: automatic (each page keeps its own), portrait or landscape. Colour: colour, grey tones, or black and white without grey. Printer: the list of the printers of the system, with copies and double-sided printing; the work then goes straight to the chosen printer. With "System print box", or when the list is not available (another system or a newer version of Obsidian), the print window of the system opens as before. If a direct printing fails, the print window of the system opens. The choices are remembered. The plugin reaches the printing of the application window only in the file src/print-system.ts, in a guarded block, and a test checks it.

Ajouté : l'onglet Impression de la fenêtre Export a maintenant ses propres réglages. Pages à imprimer : toutes, ou une liste comme 2-5, 8 ou 3- (de la page 3 à la fin). Papier : celui de la note, A4, A3, A5 ou Letter ; les pages sont réduites et centrées pour tenir sur la feuille sans être coupées. Orientation : automatique (chaque page garde la sienne), portrait ou paysage. Couleur : couleur, niveaux de gris ou noir et blanc sans gris. Imprimante : la liste des imprimantes du système, avec les copies et le recto verso ; le travail part alors directement vers l'imprimante choisie. Avec « Boîte d'impression du système », ou quand la liste n'est pas disponible (autre système ou version plus récente d'Obsidian), la boîte d'impression du système s'ouvre comme avant. Si une impression directe échoue, la boîte d'impression du système s'ouvre. Les choix sont mémorisés. Le plugin n'atteint l'impression de la fenêtre de l'application que dans le fichier src/print-system.ts, dans un bloc protégé, et un test le vérifie.

## 0.29.1

Fixed: a video embed code copied from YouTube (the HTML "iframe" code) is now recognised in the PDF, the preview and the HTML export when it is indented, in a list item, inside a paragraph or div tag, or on the same line as some text; the text around it stays as paragraphs. In the HTML export, a page opened from a file (not from a website) cannot show the YouTube player, which answers "error 153": the player is then replaced by a link, and every video keeps a link to its page under the player. A wide table no longer overflows the page: long words are broken, and a table still too wide scrolls inside its own frame.

Corrigé : un code d'intégration de vidéo copié depuis YouTube (le code HTML « iframe ») est maintenant reconnu dans le PDF, l'aperçu et l'export HTML quand il est décalé, dans un élément de liste, dans une balise p ou div, ou sur la même ligne que du texte ; le texte autour reste en paragraphes. Dans l'export HTML, une page ouverte depuis un fichier (et non depuis un site web) ne peut pas afficher le lecteur YouTube, qui répond « erreur 153 » : le lecteur est alors remplacé par un lien, et chaque vidéo garde un lien vers sa page sous le lecteur. Un tableau large ne déborde plus de la page : les mots longs sont coupés, et un tableau encore trop large défile dans son propre cadre.

## 0.29.0

Added: export to HTML. The "Export" button of the preview (it replaces "Export to PDF…" and "Print…") opens a window with three tabs: PDF, Print and HTML. The HTML tab writes one self-contained web page that works as a reader. On the left, one button opens the outline of the headings and another the thumbnails of the pictures, together or one at a time. On the right, three buttons give the light or dark mode, the full screen (Escape brings the buttons back) and the wide mode that stretches the text over the whole width. Pictures, formulas and fonts are inside the file. A video written as a YouTube or Vimeo link becomes a player. A picture twice as wide as high (at least 1500 pixels) is read as a 360 degree panorama with Pannellum (MIT licence); a setting turns this off. Web links open in the browser. The command "Export the note as HTML" opens the window on the HTML tab. A public Nextcloud link shows the text of the page instead of the page: publish the file on a website, or download it. The mode with separate folders for the media comes in a later version.

Ajouté : export en HTML. Le bouton « Export » de l'aperçu (il remplace « Exporter en PDF… » et « Imprimer… ») ouvre une fenêtre à trois onglets : PDF, Impression et HTML. L'onglet HTML écrit une page web unique et autonome qui sert de liseuse. À gauche, un bouton ouvre le plan des titres et un autre les miniatures des images, ensemble ou séparément. À droite, trois boutons donnent le mode clair ou sombre, le plein écran (la touche Échap ramène les boutons) et le mode large qui étend le texte sur toute la largeur. Les images, les formules et les polices sont dans le fichier. Une vidéo écrite avec un lien YouTube ou Vimeo devient un lecteur. Une image deux fois plus large que haute (au moins 1500 pixels) se lit comme un panorama à 360 degrés avec Pannellum (licence MIT) ; un réglage permet de le désactiver. Les liens web s'ouvrent dans le navigateur. La commande « Exporter la note en HTML » ouvre la fenêtre sur l'onglet HTML. Un lien public Nextcloud affiche le texte de la page au lieu de la page : publiez le fichier sur un site web, ou téléchargez-le. Le mode avec des dossiers séparés pour les médias viendra dans une version suivante.

## 0.28.2

Fixed: the README and the help now match the code. Duplicated sentences are removed (the French README repeated a paragraph about font weights and the fonts folder, and both READMEs said twice that the plugin creates its folders on first launch). The Lorem ipsum generator is a command of the command palette with no button in the panel. The README describes Zen mode, the chapter navigation commands, "Duplicate the selected heading" and "Diagnostic", which it did not mention.

Corrigé : le README et l'aide correspondent maintenant au code. Les phrases en double sont retirées (le README français répétait un paragraphe sur les graisses de polices et le dossier des polices, et les deux README disaient deux fois que le plugin crée ses dossiers au premier lancement). Le générateur Lorem ipsum est une commande de la palette de commandes sans bouton dans le panneau. Le README décrit le mode Zen, les commandes de navigation entre chapitres, « Dupliquer le titre sélectionné » et « Diagnostic », qu'il ne mentionnait pas.

## 0.28.1

Added: this changelog. The release page of each version now shows its description from this file.

Ajouté : ce journal des modifications. La page de la release de chaque version affiche désormais sa description tirée de ce fichier.

## 0.28.0

Added: paste cells copied from a spreadsheet (Excel, LibreOffice Calc, Google Sheets) into a table of the note. Put the cursor in a cell of the table and press Ctrl + V (Cmd + V on a Mac), or use "Paste from a spreadsheet" in the right-click menu of the table or in the command palette. The pasted cells are written as plain text from the cell of the cursor. The table receives the rows and columns that it lacks, its other cells and its caption and style do not change, and one undo restores everything.

Ajouté : coller dans un tableau de la note des cellules copiées dans un tableur (Excel, LibreOffice Calc, Google Sheets). Placez le curseur dans une cellule du tableau et faites Ctrl + V (Cmd + V sur Mac), ou utilisez « Coller depuis un tableur » dans le clic droit du tableau ou dans la palette de commandes. Les cellules sont écrites en texte brut à partir de la cellule du curseur. Le tableau reçoit les lignes et les colonnes qui lui manquent, ses autres cellules, sa légende et son style ne changent pas, et une seule annulation rétablit tout.

## 0.27.4

Changed: the installation section of the README now explains how to install Bigorneau from the community plugins of Obsidian.

Modifié : la section Installation du README explique maintenant comment installer Bigorneau depuis les plugins communautaires d'Obsidian.

## 0.27.3

Changed: new description of the plugin in the manifest.

Modifié : nouvelle description du plugin dans le manifeste.

## 0.27.2

Changed: corrections requested by the automated review of the community directory. Release notes and provenance attestations of the published files, a fixed version of a dependency of MathJax, and the README now states that the plugin reads the list of the files of the vault and the clipboard.

Modifié : corrections demandées par l'examen automatisé du répertoire communautaire. Notes de version et attestations de provenance des fichiers publiés, version corrigée d'une dépendance de MathJax, et le README précise que le plugin lit la liste des fichiers du coffre et le presse-papiers.

## 0.27.1

Changed: first version of the community directory. The detection of the Mac uses the Platform API of Obsidian, the example of the web address field follows the sentence case rule, and two deprecated slider calls are removed. No change of behaviour.

Modifié : première version du répertoire communautaire. La détection du Mac utilise l'outil Platform d'Obsidian, l'exemple du champ d'adresse web respecte la règle de casse et deux appels dépréciés des curseurs sont retirés. Aucun changement de comportement.
