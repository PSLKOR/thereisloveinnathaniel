import '../data/song_repository.dart';
import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import '../models/recommendation.dart';
import '../models/song.dart';

/// Recommends Mass Ordinary (장미사곡 1~79 in 나주노 & 미사곡 in 가톨릭 성가)
/// tailored to the liturgical season (e.g. omitting Gloria in Lent/Advent,
/// selecting Lenten/Easter variants for 황영삼).
class MassOrdinaryRecommender {
  const MassOrdinaryRecommender(this.repository);

  final SongRepository repository;

  /// Recommends up to [limit] Mass Ordinary sets suited for [mass].
  List<MassOrdinaryRecommendation> recommend(
    DailyMass mass, {
    Set<HymnBookId> books = const {HymnBookId.najuno},
    int limit = 2,
  }) {
    final sets = repository.massOrdinarySets(books: books);
    if (sets.isEmpty) return const [];

    // Rank sets by seasonal liturgical completeness.
    final ranked = <(MassOrdinarySet, int)>[];
    for (final set in sets) {
      var score = 50;
      if (mass.season == LiturgicalSeason.lent) {
        // 황영삼 explicitly includes 사순시기 복음환호송(53) & 신앙의 신비여(59)!
        if (set.hasLentAcclamation) score += 45;
        if (set.hasSeasonalMemorial) score += 20;
      } else if (mass.season == LiturgicalSeason.easter) {
        if (set.hasSeasonalMemorial) score += 25;
        if (set.composer.contains('이용현') || set.composer.contains('성기영')) {
          score += 18;
        }
      } else if (mass.season == LiturgicalSeason.advent) {
        if (set.composer.contains('한덕훈') || set.composer.contains('황영삼')) {
          score += 20;
        }
      } else {
        // Ordinary / Christmas: popular full sets
        if (set.composer.contains('신상옥') ||
            set.composer.contains('성기영') ||
            set.composer.contains('황영삼')) {
          score += 15;
        }
      }

      // Slight preference for sets with more complete parts.
      score += set.items.length;
      ranked.add((set, score));
    }

    ranked.sort((a, b) => b.$2.compareTo(a.$2));

    return ranked.take(limit).map((entry) {
      return _buildRecommendation(entry.$1, mass);
    }).toList(growable: false);
  }

  MassOrdinaryRecommendation _buildRecommendation(
    MassOrdinarySet set,
    DailyMass mass,
  ) {
    final active = <MassOrdinaryItem>[];
    final omitted = <String>[];

    for (final item in set.items) {
      // 1. Omit Gloria (대영광송) during Advent & Lent Sundays (unless Solemnity).
      if (item.partType == 'gloria' && mass.omitsGloria) {
        omitted.add('${item.songNo}. ${item.title} (${mass.season.koreanName} 생략)');
        continue;
      }

      // 2. Gospel Acclamation (복음환호송): in Lent, exclude Alleluia versions,
      //    keep only explicit Lent variant (e.g. 황영삼 53).
      if (item.partType == 'gospel_acclamation') {
        if (mass.forbidsAlleluia) {
          if (item.seasonVariant == LiturgicalSeason.lent) {
            active.add(item);
          } else {
            omitted.add('${item.songNo}. ${item.title} (사순 알렐루야 금지)');
          }
          continue;
        } else {
          // Outside Lent, skip Lent-specific gospel acclamation.
          if (item.seasonVariant == LiturgicalSeason.lent) continue;
        }
      }

      // 3. Seasonal Memorial Acclamation (e.g. 황영삼 57 부활 / 58 연중 / 59 사순).
      if (item.partType == 'memorial_acclamation' &&
          item.seasonVariant != null) {
        final targetVariant = switch (mass.season) {
          LiturgicalSeason.lent => LiturgicalSeason.lent,
          LiturgicalSeason.easter => LiturgicalSeason.easter,
          _ => LiturgicalSeason.ordinary,
        };
        if (item.seasonVariant != targetVariant) continue;
      }

      active.add(item);
    }

    final noteBuf = StringBuffer();
    if (mass.season == LiturgicalSeason.lent) {
      if (set.hasLentAcclamation) {
        noteBuf.write('사순 시기 전용 복음환호송·신앙의 신비여가 완비된 세트 (대영광송 생략)');
      } else {
        noteBuf.write('대영광송 및 알렐루야 복음환호송 생략 (사순 복음환호송은 53번 또는 낭송 권장)');
      }
    } else if (mass.omitsGloria) {
      noteBuf.write('${mass.season.koreanName} 주일 전례에 따라 대영광송 생략');
    } else {
      noteBuf.write('${mass.season.koreanName} 통상문 전곡 사용 가능');
    }

    return MassOrdinaryRecommendation(
      set: set,
      activeItems: active,
      liturgicalNote: noteBuf.toString(),
      omittedParts: omitted,
    );
  }
}
