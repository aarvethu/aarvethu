@flow:COLL-SPONSOR-RESUME @role:college @ui-verified
Feature: Resume a sponsorship campaign
  As a college partner I want to resume a paused campaign so that it starts showing my college again.

  Background:
    Given I am signed in as a college partner and I open the "Sponsorship" tab of the college console

  Scenario: College resumes a campaign
    When I choose "Resume" on a paused campaign
    Then the campaign runs again
    And it is shown as "Sponsored" to students

  Scenario: Balance is too low to resume
    Given the remaining sponsorship credits are zero
    When I choose "Resume"
    Then the campaign is paused automatically if the balance reaches zero
    And I can add credits to run it again

  Scenario: Resuming fails
    Given the campaign cannot be resumed
    Then I see the reason in a message
    And the campaign stays paused
