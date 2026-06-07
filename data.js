/*
 * data.js — World Cup album checklist.
 *
 * The album is organised by national team, each with a list of player stickers
 * (mirroring how a real Panini World Cup album is laid out). The order here
 * defines each sticker's global index, which is what the swap payload encodes —
 * so everyone using this same dataset matches up by position.
 *
 * This is a curated *starter* checklist of well-known internationals, not the
 * official licensed sticker list. Edit the teams/players freely; as long as two
 * people share the same dataset (same `id` and order) their swaps will line up.
 */
window.ALBUM = {
  id: 'wc2026',
  name: 'World Cup 2026',
  teams: [
    { country: 'Argentina', flag: '🇦🇷', players: [
      'Emiliano Martínez', 'Nahuel Molina', 'Cristian Romero', 'Nicolás Otamendi',
      'Nicolás Tagliafico', 'Rodrigo De Paul', 'Enzo Fernández', 'Alexis Mac Allister',
      'Ángel Di María', 'Lionel Messi', 'Julián Álvarez', 'Lautaro Martínez' ] },

    { country: 'Brazil', flag: '🇧🇷', players: [
      'Alisson', 'Danilo', 'Marquinhos', 'Éder Militão', 'Wendell',
      'Casemiro', 'Bruno Guimarães', 'Lucas Paquetá', 'Raphinha',
      'Vinícius Júnior', 'Rodrygo', 'Gabriel Jesus' ] },

    { country: 'France', flag: '🇫🇷', players: [
      'Mike Maignan', 'Jules Koundé', 'William Saliba', 'Dayot Upamecano',
      'Theo Hernández', 'Aurélien Tchouaméni', 'Eduardo Camavinga', 'Antoine Griezmann',
      'Ousmane Dembélé', 'Kylian Mbappé', 'Marcus Thuram', 'Randal Kolo Muani' ] },

    { country: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', players: [
      'Jordan Pickford', 'Kyle Walker', 'John Stones', 'Marc Guéhi',
      'Trent Alexander-Arnold', 'Declan Rice', 'Jude Bellingham', 'Phil Foden',
      'Bukayo Saka', 'Harry Kane', 'Cole Palmer', 'Anthony Gordon' ] },

    { country: 'Spain', flag: '🇪🇸', players: [
      'Unai Simón', 'Dani Carvajal', 'Aymeric Laporte', 'Robin Le Normand',
      'Marc Cucurella', 'Rodri', 'Fabián Ruiz', 'Pedri',
      'Dani Olmo', 'Lamine Yamal', 'Nico Williams', 'Álvaro Morata' ] },

    { country: 'Portugal', flag: '🇵🇹', players: [
      'Diogo Costa', 'João Cancelo', 'Rúben Dias', 'Pepe',
      'Nuno Mendes', 'Vitinha', 'Bruno Fernandes', 'Bernardo Silva',
      'Rafael Leão', 'Cristiano Ronaldo', 'Diogo Jota', 'Gonçalo Ramos' ] },

    { country: 'Germany', flag: '🇩🇪', players: [
      'Manuel Neuer', 'Joshua Kimmich', 'Antonio Rüdiger', 'Jonathan Tah',
      'David Raum', 'Toni Kroos', 'İlkay Gündoğan', 'Jamal Musiala',
      'Florian Wirtz', 'Kai Havertz', 'Leroy Sané', 'Niclas Füllkrug' ] },

    { country: 'Netherlands', flag: '🇳🇱', players: [
      'Bart Verbruggen', 'Denzel Dumfries', 'Virgil van Dijk', 'Nathan Aké',
      'Frenkie de Jong', 'Tijjani Reijnders', 'Xavi Simons', 'Cody Gakpo',
      'Memphis Depay', 'Donyell Malen', 'Wout Weghorst' ] },

    { country: 'Belgium', flag: '🇧🇪', players: [
      'Thibaut Courtois', 'Timothy Castagne', 'Wout Faes', 'Zeno Debast',
      'Amadou Onana', 'Youri Tielemans', 'Kevin De Bruyne', 'Jeremy Doku',
      'Leandro Trossard', 'Romelu Lukaku', 'Loïs Openda' ] },

    { country: 'Croatia', flag: '🇭🇷', players: [
      'Dominik Livaković', 'Josip Stanišić', 'Joško Gvardiol', 'Josip Šutalo',
      'Borna Sosa', 'Marcelo Brozović', 'Luka Modrić', 'Mateo Kovačić',
      'Luka Sučić', 'Ivan Perišić', 'Andrej Kramarić', 'Mario Pašalić' ] },

    { country: 'Italy', flag: '🇮🇹', players: [
      'Gianluigi Donnarumma', 'Giovanni Di Lorenzo', 'Alessandro Bastoni',
      'Riccardo Calafiori', 'Federico Dimarco', 'Nicolò Barella', 'Jorginho',
      'Davide Frattesi', 'Federico Chiesa', 'Lorenzo Pellegrini', 'Mateo Retegui' ] },

    { country: 'Uruguay', flag: '🇺🇾', players: [
      'Sergio Rochet', 'Nahitan Nández', 'Ronald Araújo', 'José María Giménez',
      'Mathías Olivera', 'Manuel Ugarte', 'Federico Valverde', 'Nicolás de la Cruz',
      'Facundo Pellistri', 'Darwin Núñez', 'Maxi Araújo' ] },

    { country: 'Mexico', flag: '🇲🇽', players: [
      'Guillermo Ochoa', 'Jorge Sánchez', 'César Montes', 'Johan Vásquez',
      'Jesús Gallardo', 'Edson Álvarez', 'Luis Chávez', 'Orbelín Pineda',
      'Hirving Lozano', 'Santiago Giménez', 'Raúl Jiménez', 'Alexis Vega' ] },

    { country: 'United States', flag: '🇺🇸', players: [
      'Matt Turner', 'Sergiño Dest', 'Chris Richards', 'Tim Ream',
      'Antonee Robinson', 'Tyler Adams', 'Weston McKennie', 'Yunus Musah',
      'Christian Pulisic', 'Gio Reyna', 'Folarin Balogun', 'Tim Weah' ] },

    { country: 'Canada', flag: '🇨🇦', players: [
      'Maxime Crépeau', 'Alistair Johnston', 'Moïse Bombito', 'Derek Cornelius',
      'Alphonso Davies', 'Stephen Eustáquio', 'Ismaël Koné', 'Jonathan Osorio',
      'Tajon Buchanan', 'Jonathan David', 'Cyle Larin' ] },

    { country: 'Japan', flag: '🇯🇵', players: [
      'Zion Suzuki', 'Hiroki Sakai', 'Takehiro Tomiyasu', 'Shogo Taniguchi',
      'Wataru Endō', 'Hidemasa Morita', 'Daichi Kamada', 'Junya Itō',
      'Takefusa Kubo', 'Kaoru Mitoma', 'Ritsu Dōan', 'Ayase Ueda' ] },

    { country: 'South Korea', flag: '🇰🇷', players: [
      'Kim Seung-gyu', 'Kim Moon-hwan', 'Kim Min-jae', 'Kim Young-gwon',
      'Kim Jin-su', 'Hwang In-beom', 'Lee Jae-sung', 'Lee Kang-in',
      'Son Heung-min', 'Hwang Hee-chan', 'Cho Gue-sung' ] },

    { country: 'Morocco', flag: '🇲🇦', players: [
      'Yassine Bounou', 'Achraf Hakimi', 'Romain Saïss', 'Nayef Aguerd',
      'Noussair Mazraoui', 'Sofyan Amrabat', 'Azzedine Ounahi', 'Hakim Ziyech',
      'Brahim Díaz', 'Sofiane Boufal', 'Youssef En-Nesyri' ] },

    { country: 'Senegal', flag: '🇸🇳', players: [
      'Édouard Mendy', 'Kalidou Koulibaly', 'Abdou Diallo', 'Krépin Diatta',
      'Idrissa Gueye', 'Pape Matar Sarr', 'Ismaïla Sarr', 'Sadio Mané',
      'Nicolas Jackson', 'Boulaye Dia', 'Habib Diarra' ] },

    { country: 'Nigeria', flag: '🇳🇬', players: [
      'Stanley Nwabali', 'Ola Aina', 'William Troost-Ekong', 'Calvin Bassey',
      'Wilfred Ndidi', 'Alex Iwobi', 'Samuel Chukwueze', 'Ademola Lookman',
      'Victor Osimhen', 'Kelechi Iheanacho', 'Moses Simon' ] },

    { country: 'Colombia', flag: '🇨🇴', players: [
      'Camilo Vargas', 'Daniel Muñoz', 'Davinson Sánchez', 'Yerry Mina',
      'Johan Mojica', 'Jefferson Lerma', 'Richard Ríos', 'James Rodríguez',
      'Luis Díaz', 'Jhon Durán', 'Rafael Santos Borré' ] },

    { country: 'Ecuador', flag: '🇪🇨', players: [
      'Hernán Galíndez', 'Ángelo Preciado', 'Félix Torres', 'Piero Hincapié',
      'Pervis Estupiñán', 'Moisés Caicedo', 'Kendry Páez', 'Gonzalo Plata',
      'Jeremy Sarmiento', 'Enner Valencia', 'Kevin Rodríguez' ] },

    { country: 'Switzerland', flag: '🇨🇭', players: [
      'Yann Sommer', 'Silvan Widmer', 'Manuel Akanji', 'Fabian Schär',
      'Ricardo Rodríguez', 'Remo Freuler', 'Granit Xhaka', 'Denis Zakaria',
      'Xherdan Shaqiri', 'Ruben Vargas', 'Breel Embolo' ] },

    { country: 'Denmark', flag: '🇩🇰', players: [
      'Kasper Schmeichel', 'Joakim Mæhle', 'Andreas Christensen', 'Joachim Andersen',
      'Victor Kristiansen', 'Pierre-Emile Højbjerg', 'Morten Hjulmand',
      'Christian Eriksen', 'Mikkel Damsgaard', 'Rasmus Højlund', 'Jonas Wind' ] }
  ]
};
