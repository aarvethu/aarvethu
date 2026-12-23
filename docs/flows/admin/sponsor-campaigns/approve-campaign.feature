@flow:ADM-SPONSOR-APPROVE @role:admin @ui-verified
Feature: Approve a sponsorship campaign
  As a Super Admin I want to approve a sponsorship campaign so that it can run from the college wallet.

  Background:
    Given I am signed in as a Super Admin and I open the "Sponsor Campaigns" tab of the Admin console

  Scenario: Admin approves a campaign
    When I choose "Review campaign" on a campaign in review
    Then I see "Review campaign" with the campaign details
    When I choose "Approve"
    Then I see "Saving…" while the decision is saved
    And the campaign goes live or is scheduled

  Scenario: Admin adds a note for the college
    When I type in "Moderation note"
    Then I see that it is "Shown to the college"
    And the college sees the note with the decision

  Scenario: The decision cannot be saved
    Given the approval cannot be saved
    Then I see the reason in a message
    And the campaign stays in review
