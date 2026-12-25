import type { MysterySet, MysterySetType } from '../types';
import { prayerData } from './prayerData';

/** The names are those of the guided Rosary, so that they are the same everywhere. */
const titleOf = (type: MysterySetType, number: number) => ({
    en: prayerData.en.mysteries_data[type].decades[number - 1].title,
    es: prayerData.es.mysteries_data[type].decades[number - 1].title,
});

/**
 * Scripture is in the public domain, so that it may be recorded: the Douay-Rheims Bible (drbo.org), and the
 * Bible of Félix Torres Amat, New Testament of 1894 (iterfidei.com), in the spelling of today and without the
 * explanations that he added in four places ("o el niño Juan", "o la venida del Mesías", "u Osario" twice).
 */
export const mysterySets: MysterySet[] = [
    {
        type: 'joyful',
        name: {
            en: 'The Joyful Mysteries',
            es: 'Los Misterios Gozosos'
        },
        days: ['monday', 'saturday'],
        mysteries: [
            {
                number: 1,
                title: titleOf('joyful', 1),
                scripture: {
                    en: {
                        reference: 'Luke 1:26-28',
                        text: 'And in the sixth month, the angel Gabriel was sent from God into a city of Galilee, called Nazareth, to a virgin espoused to a man whose name was Joseph, of the house of David; and the virgin\'s name was Mary. And the angel being come in, said unto her: Hail, full of grace, the Lord is with thee: blessed art thou among women.'
                    },
                    es: {
                        reference: 'Lucas 1:26-28',
                        text: 'Estando ya Isabel en su sexto mes, envió Dios al ángel Gabriel a Nazaret, ciudad de Galilea, a una virgen desposada con cierto varón de la casa de David, llamado José, y el nombre de la Virgen era María, y habiendo entrado el ángel a donde ella estaba, le dijo: Dios te salve, ¡oh llena de gracia!, el Señor es contigo; bendita tú eres entre todas las mujeres.'
                    }
                },
                reflection: {
                    en: 'Mary\'s "yes" to God changed the course of human history. In her humility and trust, she became the Mother of God. Let us pray for the grace to say "yes" to God\'s will in our own lives, trusting in His perfect plan.',
                    es: 'El "sí" de María a Dios cambió el curso de la historia humana. En su humildad y confianza, se convirtió en la Madre de Dios. Pidamos la gracia de decir "sí" a la voluntad de Dios en nuestras propias vidas, confiando en Su plan perfecto.'
                },
                fruit: {
                    en: 'Humility',
                    es: 'Humildad'
                },
                imageUrl: {
                sm: '/images/mysteries/annunciation-sm.webp',
                md: '/images/mysteries/annunciation-md.webp',
                lg: '/images/mysteries/annunciation-lg.webp'
            }
            },
            {
                number: 2,
                title: titleOf('joyful', 2),
                scripture: {
                    en: {
                        reference: 'Luke 1:39-42',
                        text: 'And Mary rising up in those days, went into the hill country with haste into a city of Juda. And she entered into the house of Zachary, and saluted Elizabeth. And it came to pass, that when Elizabeth heard the salutation of Mary, the infant leaped in her womb. And Elizabeth was filled with the Holy Ghost: and she cried out with a loud voice, and said: Blessed art thou among women, and blessed is the fruit of thy womb.'
                    },
                    es: {
                        reference: 'Lucas 1:39-42',
                        text: 'Por aquellos días partió María y se fue apresuradamente a las montañas de Judea, a una ciudad de la tribu de Judá; y habiendo entrado en la casa de Zacarías, saludó a Isabel. Lo mismo fue oír Isabel la salutación de María, que la criatura dio saltos de placer en su vientre, e Isabel se sintió llena del Espíritu Santo; y exclamando en alta voz, dijo a María: Bendita tú eres entre todas las mujeres, y bendito es el fruto de tu vientre.'
                    }
                },
                reflection: {
                    en: 'Mary, carrying Jesus within her, brings joy and the Holy Spirit to Elizabeth and John the Baptist. Through her charity and service, she shows us how to bring Christ to others. May we, like Mary, carry Christ to all we meet.',
                    es: 'María, llevando a Jesús en su seno, trae alegría y el Espíritu Santo a Isabel y a Juan el Bautista. A través de su caridad y servicio, nos muestra cómo llevar a Cristo a los demás. Que nosotros, como María, llevemos a Cristo a todos los que encontremos.'
                },
                fruit: {
                    en: 'Love of Neighbor',
                    es: 'Amor al Prójimo'
                },
                imageUrl: {
                sm: '/images/mysteries/visitation-sm.webp',
                md: '/images/mysteries/visitation-md.webp',
                lg: '/images/mysteries/visitation-lg.webp'
            }
            },
            {
                number: 3,
                title: titleOf('joyful', 3),
                scripture: {
                    en: {
                        reference: 'Luke 2:6-7',
                        text: 'And it came to pass, that when they were there, her days were accomplished, that she should be delivered. And she brought forth her firstborn son, and wrapped him up in swaddling clothes, and laid him in a manger; because there was no room for them in the inn.'
                    },
                    es: {
                        reference: 'Lucas 2:6-7',
                        text: 'Y sucedió que hallándose allí, le llegó la hora del parto, y parió a su Hijo primogénito, y envolvióle en pañales, y recostóle en un pesebre, porque no hubo lugar para ellos en el mesón.'
                    }
                },
                reflection: {
                    en: 'The King of Kings is born in poverty and humility. God becomes man in the most humble circumstances, teaching us that true greatness lies in humility and simplicity. Let us welcome Jesus into our hearts as the shepherds welcomed Him in Bethlehem.',
                    es: 'El Rey de Reyes nace en la pobreza y la humildad. Dios se hace hombre en las circunstancias más humildes, enseñándonos que la verdadera grandeza reside en la humildad y la sencillez. Acojamos a Jesús en nuestros corazones como los pastores lo acogieron en Belén.'
                },
                fruit: {
                    en: 'Poverty',
                    es: 'Pobreza'
                },
                imageUrl: {
                sm: '/images/mysteries/nativity-sm.webp',
                md: '/images/mysteries/nativity-md.webp',
                lg: '/images/mysteries/nativity-lg.webp'
            }
            },
            {
                number: 4,
                title: titleOf('joyful', 4),
                scripture: {
                    en: {
                        reference: 'Luke 2:22, 25, 28-30',
                        text: 'And after the days of her purification, according to the law of Moses, were accomplished, they carried him to Jerusalem, to present him to the Lord. And behold there was a man in Jerusalem named Simeon, and this man was just and devout, waiting for the consolation of Israel; and the Holy Ghost was in him. He also took him into his arms, and blessed God, and said: Now thou dost dismiss thy servant, O Lord, according to thy word in peace; because my eyes have seen thy salvation.'
                    },
                    es: {
                        reference: 'Lucas 2:22, 25, 28-30',
                        text: 'Cumplido asimismo el tiempo de la purificación de la madre, según la ley de Moisés, llevaron al niño a Jerusalén, para presentarle al Señor. Había a la sazón en Jerusalén un hombre justo, y temeroso de Dios, llamado Simeón, el cual esperaba de día en día la consolación de Israel, y el Espíritu Santo moraba en él. Tomándole Simeón en sus brazos, bendijo a Dios, diciendo: Ahora, Señor, ahora sí que sacas en paz de este mundo a tu siervo, según tu promesa. Porque ya mis ojos han visto al Salvador que nos has dado.'
                    }
                },
                reflection: {
                    en: 'Mary and Joseph obediently fulfill the Law, presenting Jesus in the Temple. Simeon recognizes the Messiah and prophesies that a sword will pierce Mary\'s heart. Let us offer ourselves to God as Mary and Joseph offered Jesus.',
                    es: 'María y José cumplen obedientemente la Ley, presentando a Jesús en el Templo. Simeón reconoce al Mesías y profetiza que una espada atravesará el corazón de María. Ofrezcámonos a Dios como María y José ofrecieron a Jesús.'
                },
                fruit: {
                    en: 'Obedience',
                    es: 'Obediencia'
                },
                imageUrl: {
                sm: '/images/mysteries/presentation-sm.webp',
                md: '/images/mysteries/presentation-md.webp',
                lg: '/images/mysteries/presentation-lg.webp'
            }
            },
            {
                number: 5,
                title: titleOf('joyful', 5),
                scripture: {
                    en: {
                        reference: 'Luke 2:46, 48-49',
                        text: 'And it came to pass, that, after three days, they found him in the temple, sitting in the midst of the doctors, hearing them, and asking them questions. And seeing him, they wondered. And his mother said to him: Son, why hast thou done so to us? behold thy father and I have sought thee sorrowing. And he said to them: How is it that you sought me? did you not know, that I must be about my father\'s business?'
                    },
                    es: {
                        reference: 'Lucas 2:46, 48-49',
                        text: 'Y al cabo de tres días de haberle perdido, le hallaron en el templo, sentado en medio de los doctores, que ora los escuchaba, ora les preguntaba. Al verle, pues, sus padres, quedaron maravillados. Y su madre le dijo: Hijo, ¿por qué te has portado así con nosotros? Mira cómo tu padre y yo llenos de aflicción te hemos andado buscando. Y él les respondió: ¿Cómo es que me buscabais? ¿No sabíais que yo debo emplearme en las cosas que miran al servicio de mi Padre?'
                    }
                },
                reflection: {
                    en: 'Even as a child, Jesus shows His divine mission and wisdom. Mary and Joseph search for Him with anguish, teaching us to always seek Jesus when we feel lost. May we always put God first in our lives.',
                    es: 'Incluso siendo niño, Jesús muestra su misión divina y sabiduría. María y José lo buscan con angustia, enseñándonos a buscar siempre a Jesús cuando nos sentimos perdidos. Que siempre pongamos a Dios primero en nuestras vidas.'
                },
                fruit: {
                    en: 'Piety',
                    es: 'Piedad'
                },
                imageUrl: {
                sm: '/images/mysteries/finding-temple-sm.webp',
                md: '/images/mysteries/finding-temple-md.webp',
                lg: '/images/mysteries/finding-temple-lg.webp'
            }
            }
        ]
    },
    {
        type: 'luminous',
        name: {
            en: 'The Luminous Mysteries',
            es: 'Los Misterios Luminosos'
        },
        days: ['thursday'],
        mysteries: [
            {
                number: 1,
                title: titleOf('luminous', 1),
                scripture: {
                    en: {
                        reference: 'Matthew 3:16-17',
                        text: 'And Jesus being baptized, forthwith came out of the water: and lo, the heavens were opened to him: and he saw the Spirit of God descending as a dove, and coming upon him. And behold a voice from heaven, saying: This is my beloved Son, in whom I am well pleased.'
                    },
                    es: {
                        reference: 'Mateo 3:16-17',
                        text: 'Bautizado, pues, Jesús, al instante que salió del agua, se le abrieron los cielos, y vio bajar al Espíritu de Dios a manera de paloma, y posar sobre él. Y oyóse una voz del cielo que decía: Este es mi querido Hijo, en quien tengo puesta toda mi complacencia.'
                    }
                },
                reflection: {
                    en: 'At His baptism, Jesus begins His public ministry. The Father proclaims Him as His beloved Son, and the Holy Spirit descends upon Him. We too are beloved children of God through our baptism. Let us live worthy of this great gift.',
                    es: 'En su bautismo, Jesús comienza su ministerio público. El Padre lo proclama como su Hijo amado, y el Espíritu Santo desciende sobre Él. Nosotros también somos hijos amados de Dios por nuestro bautismo. Vivamos dignos de este gran don.'
                },
                fruit: {
                    en: 'Openness to the Holy Spirit',
                    es: 'Apertura al Espíritu Santo'
                },
                imageUrl: {
                sm: '/images/mysteries/baptism-sm.webp',
                md: '/images/mysteries/baptism-md.webp',
                lg: '/images/mysteries/baptism-lg.webp'
            }
            },
            {
                number: 2,
                title: titleOf('luminous', 2),
                scripture: {
                    en: {
                        reference: 'John 2:1-3, 11',
                        text: 'And the third day, there was a marriage in Cana of Galilee: and the mother of Jesus was there. And Jesus also was invited, and his disciples, to the marriage. And the wine failing, the mother of Jesus saith to him: They have no wine. This beginning of miracles did Jesus in Cana of Galilee; and manifested his glory, and his disciples believed in him.'
                    },
                    es: {
                        reference: 'Juan 2:1-3, 11',
                        text: 'Tres días después se celebraron unas bodas en Caná de Galilea, donde se hallaba la madre de Jesús. Fue también convidado a las bodas Jesús con sus discípulos. Y como viniese a faltar el vino, dijo a Jesús su madre: No tienen vino. Así en Caná de Galilea hizo Jesús el primero de sus milagros, con que manifestó su gloria, y sus discípulos creyeron más en él.'
                    }
                },
                reflection: {
                    en: 'At Mary\'s request, Jesus performs His first miracle, changing water into wine. Mary\'s words, "Do whatever He tells you," are a guide for our lives. Through her intercession, Jesus continues to work miracles in our lives.',
                    es: 'A petición de María, Jesús realiza su primer milagro, convirtiendo el agua en vino. Las palabras de María, "Haced lo que Él os diga", son una guía para nuestras vidas. Por su intercesión, Jesús continúa obrando milagros en nuestras vidas.'
                },
                fruit: {
                    en: 'To Jesus through Mary',
                    es: 'A Jesús por María'
                },
                imageUrl: {
                sm: '/images/mysteries/wedding_cana-sm.webp',
                md: '/images/mysteries/wedding_cana-md.webp',
                lg: '/images/mysteries/wedding_cana-lg.webp'
            }
            },
            {
                number: 3,
                title: titleOf('luminous', 3),
                scripture: {
                    en: {
                        reference: 'Mark 1:14-15',
                        text: 'And after that John was delivered up, Jesus came into Galilee, preaching the gospel of the kingdom of God, and saying: The time is accomplished, and the kingdom of God is at hand: repent, and believe the gospel.'
                    },
                    es: {
                        reference: 'Marcos 1:14-15',
                        text: 'Pero después que Juan fue puesto en la cárcel, vino Jesús a la alta Galilea, predicando el Evangelio del reino de Dios, y diciendo: Se ha cumplido ya el tiempo, y el reino de Dios está cerca; haced penitencia, y creed al Evangelio.'
                    }
                },
                reflection: {
                    en: 'Jesus proclaims the Kingdom of God and calls us to repentance and faith. His message is urgent and transformative. Let us open our hearts to His word and live as citizens of His Kingdom.',
                    es: 'Jesús proclama el Reino de Dios y nos llama al arrepentimiento y la fe. Su mensaje es urgente y transformador. Abramos nuestros corazones a su palabra y vivamos como ciudadanos de su Reino.'
                },
                fruit: {
                    en: 'Repentance and Trust in God',
                    es: 'Arrepentimiento y confianza en Dios'
                },
                imageUrl: {
                sm: '/images/mysteries/proclamation-sm.webp',
                md: '/images/mysteries/proclamation-md.webp',
                lg: '/images/mysteries/proclamation-lg.webp'
            }
            },
            {
                number: 4,
                title: titleOf('luminous', 4),
                scripture: {
                    en: {
                        reference: 'Matthew 17:1-2',
                        text: 'And after six days Jesus taketh unto him Peter and James, and John his brother, and bringeth them up into a high mountain apart: and he was transfigured before them. And his face did shine as the sun: and his garments became white as snow.'
                    },
                    es: {
                        reference: 'Mateo 17:1-2',
                        text: 'Seis días después tomó Jesús consigo a Pedro, y a Santiago, y a Juan su hermano, y subiendo con ellos solos a un alto monte, se transfiguró en su presencia, de modo que su rostro se puso resplandeciente como el sol, y sus vestidos blancos como la nieve.'
                    }
                },
                reflection: {
                    en: 'On Mount Tabor, Jesus reveals His divine glory to strengthen the apostles for the trials ahead. This glimpse of heaven reminds us of our ultimate destiny. May we keep our eyes fixed on the glory that awaits us.',
                    es: 'En el Monte Tabor, Jesús revela su gloria divina para fortalecer a los apóstoles ante las pruebas venideras. Este vislumbre del cielo nos recuerda nuestro destino final. Que mantengamos nuestros ojos fijos en la gloria que nos espera.'
                },
                fruit: {
                    en: 'Desire for Holiness',
                    es: 'Deseo de santidad'
                },
                imageUrl: {
                sm: '/images/mysteries/transfiguration-sm.webp',
                md: '/images/mysteries/transfiguration-md.webp',
                lg: '/images/mysteries/transfiguration-lg.webp'
            }
            },
            {
                number: 5,
                title: titleOf('luminous', 5),
                scripture: {
                    en: {
                        reference: 'Luke 22:19-20',
                        text: 'And taking bread, he gave thanks, and brake; and gave to them, saying: This is my body, which is given for you. Do this for a commemoration of me. In like manner the chalice also, after he had supped, saying: This is the chalice, the new testament in my blood, which shall be shed for you.'
                    },
                    es: {
                        reference: 'Lucas 22:19-20',
                        text: 'Después de acabada la cena tomó el pan, dio de nuevo gracias, le partió, y diósele, diciendo: Este es mi cuerpo, el cual se da por vosotros; haced esto en memoria mía. Del mismo modo tomó el cáliz, después que hubo cenado, diciendo: Este cáliz es la nueva alianza sellada con mi sangre, que se derramará por vosotros.'
                    }
                },
                reflection: {
                    en: 'At the Last Supper, Jesus gives us the greatest gift: Himself in the Eucharist. He becomes our spiritual food, uniting us to Him and to each other. Let us receive Him worthily and with deep gratitude.',
                    es: 'En la Última Cena, Jesús nos da el mayor regalo: Él mismo en la Eucaristía. Se convierte en nuestro alimento espiritual, uniéndonos a Él y entre nosotros. Recibámoslo dignamente y con profunda gratitud.'
                },
                fruit: {
                    en: 'Adoration',
                    es: 'Adoración'
                },
                imageUrl: {
                sm: '/images/mysteries/eucharist-sm.webp',
                md: '/images/mysteries/eucharist-md.webp',
                lg: '/images/mysteries/eucharist-lg.webp'
            }
            }
        ]
    },
    {
        type: 'sorrowful',
        name: {
            en: 'The Sorrowful Mysteries',
            es: 'Los Misterios Dolorosos'
        },
        days: ['tuesday', 'friday'],
        mysteries: [
            {
                number: 1,
                title: titleOf('sorrowful', 1),
                scripture: {
                    en: {
                        reference: 'Luke 22:41-44',
                        text: 'And he was withdrawn away from them a stone\'s cast; and kneeling down, he prayed, saying: Father, if thou wilt, remove this chalice from me: but yet not my will, but thine be done. And there appeared to him an angel from heaven, strengthening him. And being in an agony, he prayed the longer. And his sweat became as drops of blood, trickling down upon the ground.'
                    },
                    es: {
                        reference: 'Lucas 22:41-44',
                        text: 'Y apartándose de ellos como la distancia de un tiro de piedra, hincadas las rodillas, hacía oración, diciendo: Padre mío, si es de tu agrado, aleja de mí este cáliz. No obstante, no se haga mi voluntad, sino la tuya. En esto se le apareció un ángel del cielo, confortándole. Y entrando en agonía, oraba con mayor intensión. Y vínole un sudor como de gotas de sangre, que chorreaba hasta el suelo.'
                    }
                },
                reflection: {
                    en: 'In the Garden of Gethsemane, Jesus experiences profound anguish, yet He submits to the Father\'s will. He shows us how to face our own trials with prayer and surrender to God\'s plan.',
                    es: 'En el Huerto de Getsemaní, Jesús experimenta una profunda angustia, pero se somete a la voluntad del Padre. Nos muestra cómo enfrentar nuestras propias pruebas con oración y entrega al plan de Dios.'
                },
                fruit: {
                    en: 'Sorrow for Sin',
                    es: 'Dolor por los pecados'
                },
                imageUrl: {
                sm: '/images/mysteries/agony_garden-sm.webp',
                md: '/images/mysteries/agony_garden-md.webp',
                lg: '/images/mysteries/agony_garden-lg.webp'
            }
            },
            {
                number: 2,
                title: titleOf('sorrowful', 2),
                scripture: {
                    en: {
                        reference: 'John 19:1',
                        text: 'Then therefore, Pilate took Jesus, and scourged him.'
                    },
                    es: {
                        reference: 'Juan 19:1',
                        text: 'Tomó entonces Pilato a Jesús, y mandó azotarle.'
                    }
                },
                reflection: {
                    en: 'Jesus endures brutal scourging for our sins. Each lash was for our healing and redemption. Let us contemplate the price of our salvation and turn away from sin.',
                    es: 'Jesús soporta una brutal flagelación por nuestros pecados. Cada latigazo fue para nuestra sanación y redención. Contemplemos el precio de nuestra salvación y alejémonos del pecado.'
                },
                fruit: {
                    en: 'Purity',
                    es: 'Pureza'
                },
                imageUrl: {
                sm: '/images/mysteries/scourging-sm.webp',
                md: '/images/mysteries/scourging-md.webp',
                lg: '/images/mysteries/scourging-lg.webp'
            }
            },
            {
                number: 3,
                title: titleOf('sorrowful', 3),
                scripture: {
                    en: {
                        reference: 'Matthew 27:28-29',
                        text: 'And stripping him, they put a scarlet cloak about him. And platting a crown of thorns, they put it upon his head, and a reed in his right hand. And bowing the knee before him, they mocked him, saying: Hail, king of the Jews.'
                    },
                    es: {
                        reference: 'Mateo 27:28-29',
                        text: 'Y desnudándole, le cubrieron con un manto de grana; y entretejiendo una corona de espinas, se la pusieron sobre la cabeza, y una caña por cetro en su mano derecha. Y con la rodilla hincada en tierra, le escarnecían, diciendo: Dios te salve, rey de los judíos.'
                    }
                },
                reflection: {
                    en: 'Jesus, the true King, is mocked and crowned with thorns. He accepts this humiliation out of love for us. May we honor Him as our King and reject the pride that led to His suffering.',
                    es: 'Jesús, el verdadero Rey, es burlado y coronado con espinas. Acepta esta humillación por amor a nosotros. Honrémoslo como nuestro Rey y rechacemos el orgullo que llevó a su sufrimiento.'
                },
                fruit: {
                    en: 'Moral Courage',
                    es: 'Coraje moral'
                },
                imageUrl: {
                sm: '/images/mysteries/crowning_with_thorns-sm.webp',
                md: '/images/mysteries/crowning_with_thorns-md.webp',
                lg: '/images/mysteries/crowning_with_thorns-lg.webp'
            }
            },
            {
                number: 4,
                title: titleOf('sorrowful', 4),
                scripture: {
                    en: {
                        reference: 'John 19:17',
                        text: 'And bearing his own cross, he went forth to that place which is called Calvary, but in Hebrew Golgotha.'
                    },
                    es: {
                        reference: 'Juan 19:17',
                        text: 'Y llevando él mismo a cuestas su cruz, fue caminando hacia el sitio llamado el Calvario, y en hebreo Gólgota.'
                    }
                },
                reflection: {
                    en: 'Jesus carries His cross to Calvary, falling under its weight yet rising again. He invites us to take up our own crosses and follow Him. With His help, we can bear any burden.',
                    es: 'Jesús lleva su cruz al Calvario, cayendo bajo su peso pero levantándose de nuevo. Nos invita a tomar nuestras propias cruces y seguirlo. Con su ayuda, podemos soportar cualquier carga.'
                },
                fruit: {
                    en: 'Patience',
                    es: 'Paciencia'
                },
                imageUrl: {
                sm: '/images/mysteries/carrying_cross-sm.webp',
                md: '/images/mysteries/carrying_cross-md.webp',
                lg: '/images/mysteries/carrying_cross-lg.webp'
            }
            },
            {
                number: 5,
                title: titleOf('sorrowful', 5),
                scripture: {
                    en: {
                        reference: 'Luke 23:33-34, 46',
                        text: 'And when they were come to the place which is called Calvary, they crucified him there; and the robbers, one on the right hand, and the other on the left. And Jesus said: Father, forgive them, for they know not what they do. And Jesus crying out with a loud voice, said: Father, into thy hands I commend my spirit. And saying this, he gave up the ghost.'
                    },
                    es: {
                        reference: 'Lucas 23:33-34, 46',
                        text: 'Llegados que fueron al lugar llamado Calvario, allí le crucificaron; y con él a los ladrones, uno a la diestra, y otro a la izquierda. Entre tanto Jesús decía: Padre mío, perdónales, porque no saben lo que hacen. Entonces Jesús, clamando con una voz muy grande, dijo: Padre mío, en tus manos encomiendo mi espíritu. Y diciendo esto, expiró.'
                    }
                },
                reflection: {
                    en: 'On the cross, Jesus offers the perfect sacrifice for our sins. His last words are of forgiveness and trust. Through His death, we receive eternal life. Let us never forget the price of our redemption.',
                    es: 'En la cruz, Jesús ofrece el sacrificio perfecto por nuestros pecados. Sus últimas palabras son de perdón y confianza. Por su muerte, recibimos la vida eterna. Nunca olvidemos el precio de nuestra redención.'
                },
                fruit: {
                    en: 'Perseverance',
                    es: 'Perseverancia'
                },
                imageUrl: {
                sm: '/images/mysteries/crucifixion-sm.webp',
                md: '/images/mysteries/crucifixion-md.webp',
                lg: '/images/mysteries/crucifixion-lg.webp'
            }
            }
        ]
    },
    {
        type: 'glorious',
        name: {
            en: 'The Glorious Mysteries',
            es: 'Los Misterios Gloriosos'
        },
        days: ['wednesday', 'sunday'],
        mysteries: [
            {
                number: 1,
                title: titleOf('glorious', 1),
                scripture: {
                    en: {
                        reference: 'Matthew 28:5-6',
                        text: 'And the angel answering, said to the women: Fear not you; for I know that you seek Jesus who was crucified. He is not here, for he is risen, as he said.'
                    },
                    es: {
                        reference: 'Mateo 28:5-6',
                        text: 'Mas el ángel, dirigiéndose a las mujeres, les dijo: Vosotras no tenéis que temer; que bien sé que venís en busca de Jesús, que fue crucificado; ya no está aquí, porque ha resucitado, según predijo.'
                    }
                },
                reflection: {
                    en: 'Christ is risen! Death is conquered, and we have hope of eternal life. The Resurrection is the foundation of our faith. Let us live as Easter people, filled with joy and hope.',
                    es: '¡Cristo ha resucitado! La muerte es vencida, y tenemos esperanza de vida eterna. La Resurrección es el fundamento de nuestra fe. Vivamos como pueblo de Pascua, llenos de alegría y esperanza.'
                },
                fruit: {
                    en: 'Faith',
                    es: 'Fe'
                },
                imageUrl: {
                sm: '/images/mysteries/resurrection-sm.webp',
                md: '/images/mysteries/resurrection-md.webp',
                lg: '/images/mysteries/resurrection-lg.webp'
            }
            },
            {
                number: 2,
                title: titleOf('glorious', 2),
                scripture: {
                    en: {
                        reference: 'Acts 1:9-11',
                        text: 'And when he had said these things, while they looked on, he was raised up: and a cloud received him out of their sight. And while they were beholding him going up to heaven, behold two men stood by them in white garments. Who also said: Ye men of Galilee, why stand you looking up to heaven? This Jesus who is taken up from you into heaven, shall so come, as you have seen him going into heaven.'
                    },
                    es: {
                        reference: 'Hechos 1:9-11',
                        text: 'Dicho esto, se fue elevando a vista de ellos por los aires, hasta que una nube le encubrió a sus ojos. Y estando atentos a mirar cómo iba subiéndose al cielo, he aquí que aparecieron cerca de ellos dos personajes con vestiduras blancas, los cuales les dijeron: Varones de Galilea, ¿por qué estáis ahí parados mirando al cielo? Este Jesús, que separándose de vosotros se ha subido al cielo, vendrá de la misma suerte que le acabáis de ver subir allá.'
                    }
                },
                reflection: {
                    en: 'Jesus ascends to heaven to prepare a place for us. Though He is no longer visible, He remains with us always. Let us keep our eyes on heaven, our true home.',
                    es: 'Jesús asciende al cielo para prepararnos un lugar. Aunque ya no es visible, permanece con nosotros siempre. Mantengamos nuestros ojos en el cielo, nuestro verdadero hogar.'
                },
                fruit: {
                    en: 'Hope',
                    es: 'Esperanza'
                },
                imageUrl: {
                sm: '/images/mysteries/ascension-sm.webp',
                md: '/images/mysteries/ascension-md.webp',
                lg: '/images/mysteries/ascension-lg.webp'
            }
            },
            {
                number: 3,
                title: titleOf('glorious', 3),
                scripture: {
                    en: {
                        reference: 'Acts 2:1-4',
                        text: 'And when the days of the Pentecost were accomplished, they were all together in one place: and suddenly there came a sound from heaven, as of a mighty wind coming, and it filled the whole house where they were sitting. And there appeared to them parted tongues as it were of fire, and it sat upon every one of them: and they were all filled with the Holy Ghost.'
                    },
                    es: {
                        reference: 'Hechos 2:1-4',
                        text: 'Al cumplirse, pues, los días de Pentecostés, estaban todos juntos en un mismo lugar, cuando de repente sobrevino del cielo un ruido, como de viento impetuoso que soplaba, y llenó toda la casa donde estaban. Al mismo tiempo vieron aparecer unas como lenguas de fuego, que se repartieron y se asentaron sobre cada uno de ellos; entonces fueron llenados todos del Espíritu Santo.'
                    }
                },
                reflection: {
                    en: 'The Holy Spirit descends upon the apostles, transforming them from fearful men into bold witnesses. The same Spirit dwells in us through baptism. Let us open our hearts to His gifts and guidance.',
                    es: 'El Espíritu Santo desciende sobre los apóstoles, transformándolos de hombres temerosos en testigos valientes. El mismo Espíritu habita en nosotros por el bautismo. Abramos nuestros corazones a sus dones y guía.'
                },
                fruit: {
                    en: 'Love of God',
                    es: 'Amor a Dios'
                },
                imageUrl: {
                sm: '/images/mysteries/pentecost-sm.webp',
                md: '/images/mysteries/pentecost-md.webp',
                lg: '/images/mysteries/pentecost-lg.webp'
            }
            },
            {
                number: 4,
                title: titleOf('glorious', 4),
                scripture: {
                    en: {
                        reference: 'Revelation 12:1',
                        text: 'And a great sign appeared in heaven: A woman clothed with the sun, and the moon under her feet, and on her head a crown of twelve stars.'
                    },
                    es: {
                        reference: 'Apocalipsis 12:1',
                        text: 'En esto apareció un gran prodigio en el cielo, una mujer vestida del sol, y la luna debajo de sus pies, y en su cabeza una corona de doce estrellas.'
                    }
                },
                reflection: {
                    en: 'Mary, preserved from sin, is assumed body and soul into heaven. She is our mother and our hope, showing us the glory that awaits the faithful. May we follow her example of holiness.',
                    es: 'María, preservada del pecado, es asunta en cuerpo y alma al cielo. Ella es nuestra madre y nuestra esperanza, mostrándonos la gloria que espera a los fieles. Sigamos su ejemplo de santidad.'
                },
                fruit: {
                    en: 'Grace of a Happy Death',
                    es: 'Gracia de una buena muerte'
                },
                imageUrl: {
                sm: '/images/mysteries/assumption-sm.webp',
                md: '/images/mysteries/assumption-md.webp',
                lg: '/images/mysteries/assumption-lg.webp'
            }
            },
            {
                number: 5,
                title: titleOf('glorious', 5),
                scripture: {
                    en: {
                        reference: 'Revelation 12:1',
                        text: 'And a great sign appeared in heaven: A woman clothed with the sun, and the moon under her feet, and on her head a crown of twelve stars.'
                    },
                    es: {
                        reference: 'Apocalipsis 12:1',
                        text: 'En esto apareció un gran prodigio en el cielo, una mujer vestida del sol, y la luna debajo de sus pies, y en su cabeza una corona de doce estrellas.'
                    }
                },
                reflection: {
                    en: 'Mary is crowned Queen of Heaven and Earth. She reigns with her Son and intercedes for us constantly. Let us honor her as our Queen and trust in her maternal care.',
                    es: 'María es coronada Reina del Cielo y de la Tierra. Reina con su Hijo e intercede por nosotros constantemente. Honrémosla como nuestra Reina y confiemos en su cuidado maternal.'
                },
                fruit: {
                    en: 'Trust in Mary\'s Intercession',
                    es: 'Confianza en la intercesión de María'
                },
                imageUrl: {
                sm: '/images/mysteries/coronation-sm.webp',
                md: '/images/mysteries/coronation-md.webp',
                lg: '/images/mysteries/coronation-lg.webp'
            }
            }
        ]
    }
];
