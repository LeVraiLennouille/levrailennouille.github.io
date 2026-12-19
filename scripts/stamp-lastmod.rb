#!/usr/bin/env ruby
# frozen_string_literal: true

# Écrit `last_modified_at` dans le front matter des pages (.html/.md).
#
#   ruby scripts/stamp-lastmod.rb             # pages du commit en cours (hook pre-commit)
#   ruby scripts/stamp-lastmod.rb --backfill  # toutes les pages, date de leur dernier commit
#
# Aucune dépendance : Ruby est déjà là pour Jekyll.

require "time"

BACKFILL = ARGV.include?("--backfill")
IGNORED  = %r{\A(_site|_includes|_layouts|_data|_sass|\.github|\.githooks|node_modules|vendor|scripts)/}
PAGE     = /\.(html|md|markdown)\z/i

def git(*args)
  IO.popen(["git", "-c", "core.quotepath=false", *args], err: File::NULL, &:read).to_s
end

def candidates
  list = BACKFILL ? git("ls-files") : git("diff", "--cached", "--name-only", "--diff-filter=ACMR")
  list.split("\n").select { |p| p.match?(PAGE) && !p.match?(IGNORED) && File.file?(p) }
end

def stamp(path, date)
  content = File.binread(path).force_encoding("UTF-8")
  lines   = content.lines                       # conserve les fins de ligne (CRLF ou LF)
  return false unless lines.first&.match?(/\A---[ \t]*\r?\n\z/)

  close = (1...lines.size).find { |i| lines[i].match?(/\A---[ \t]*\r?\n?\z/) }
  return false unless close

  eol  = lines.first.end_with?("\r\n") ? "\r\n" : "\n"
  line = "last_modified_at: #{date}#{eol}"
  idx  = (1...close).find { |i| lines[i].start_with?("last_modified_at:") }

  if idx
    return false if lines[idx] == line
    lines[idx] = line
  else
    lines.insert(close, line)
  end

  File.binwrite(path, lines.join)
  true
end

now = Time.now.iso8601

candidates.each do |path|
  unless BACKFILL
    # Modifs non indexées (git add -p) : on ne touche pas, sinon git add les embarquerait.
    unless system("git", "diff", "--quiet", "--", path)
      warn "lastmod : #{path} a des modifs non indexées, ignoré"
      next
    end
  end

  date = BACKFILL ? git("log", "-1", "--format=%cI", "--", path).strip : now
  next if date.empty?

  changed = stamp(path, date)
  system("git", "add", "--", path) if changed && !BACKFILL
  puts "lastmod : #{path} -> #{date}" if changed
end
