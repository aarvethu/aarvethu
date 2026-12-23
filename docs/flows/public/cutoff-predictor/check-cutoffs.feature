@flow:PUB-CUTOFF-PREDICT @role:public @ui-verified
Feature: Predict matching colleges from a score
  As a student I want to compare my entrance score against published cutoffs so that I know which colleges are likely within reach.

  Background:
    Given I am signed in as a student and I open the "Cutoff Predictor" page

  Scenario: Student checks cutoffs
    When I see the heading "Cutoff Predictor" and the note "Compare your score against colleges' published cutoffs. Any match is indicative only — the data comes from what colleges publish, not a statistical model."
    And I choose an exam in "Entrance exam"
    And I enter my score in "Your score / percentile"
    And I choose "Check cutoffs"
    Then I see the matching colleges with "Likely above", "Below cutoff" or "Published cutoff:" and the published cutoff text
    And I see "Results are indicative, based on college-published cutoff text only."

  Scenario: Student has not entered a score
    When I choose "Check cutoffs" without picking an exam and score
    Then I see "Pick an exam and enter your score"
    And I see "We'll compare it against published cutoffs for colleges accepting that exam."

  Scenario: Nothing matches the score
    Given no college matches my exam and score
    When I choose "Check cutoffs"
    Then I see "No matching colleges"
    And I see "No college in our directory publishes a cutoff for that exam, or none matched your input."

  Scenario: No exam has published cutoffs
    Given no college has published a cutoff for any exam
    Then the exam list shows "No exams with published cutoffs yet."
    And "Check cutoffs" stays unavailable

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Cutoff Predictor" page
    Then I am asked to sign in as a student
